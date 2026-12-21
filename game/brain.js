/* LÉDA Live Store — intelligence engine core (pure, deterministic, testable).
 * Spatial collision polygons for every fixture/wall, swept circle collision
 * with push-out + slide, hard agent-agent separation, customer/staff
 * parameters, and the causal economy rules (price/promo/queue/stock/staff
 * all affect each other). Imported by store3d.js, bundled into the IIFE,
 * and unit/soak-tested directly in node (tests/brain.test.mjs). */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function mulberry(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s; t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------------- collision polygons ----------------
 * Every shelf/wall/fixture is a spatial polygon (axis-aligned rectangle in
 * store space, stored as 4 corners so the geometry is a real polygon, not a
 * point test). Moving assets are circles; they may never cross a boundary. */
export const TILLS_X = [-15, -10, -5, 0];
function rect(id, kind, x, z, w, d) {
  return {
    id, kind, x, z, w, d,
    poly: [
      { x: x - w / 2, z: z - d / 2 }, { x: x + w / 2, z: z - d / 2 },
      { x: x + w / 2, z: z + d / 2 }, { x: x - w / 2, z: z + d / 2 },
    ],
  };
}
export const OBSTACLES = [
  ...[-12, -6, 0, 6].map((x, i) => rect('gondola' + i, 'gondola', x, -3, 2.3, 13)),
  rect('produce', 'produce', 17.5, 0, 5, 9.5),
  rect('bakery', 'bakery', 16.5, -12.4, 9.5, 3),
  rect('fridge-dairy', 'fridge', -14, -14.4, 14.5, 2.2),
  rect('fridge-meat', 'fridge', 2.5, -14.4, 12.5, 2.2),
  rect('freezer', 'freezer', -19, 1, 3.2, 9.5),
  rect('promo', 'promo', 11, 7.2, 3.4, 2.2),
  ...TILLS_X.map((x, i) => rect('till' + i, 'till', x, 11, 2.7, 3.4)),
  ...[6, 8.6, 11.2].map((x, i) => rect('selfcheckout' + i, 'till', x, 11.4, 1.5, 1.6)),
  rect('cart-corral', 'corral', 20.6, 11.5, 3.6, 6.5),
  rect('backroom-crates', 'crates', -20.5, -13.8, 3.6, 3),
  rect('bottle-pallet-a', 'pallet', 9.8, -9.8, 1.7, 1.5),
  rect('bottle-pallet-b', 'pallet', 9.8, -7.6, 1.7, 1.5),
  rect('bottle-pallet-c', 'pallet', -19.0, 7.8, 1.7, 1.5), // was -15.8: sat on till-0 queue head
  rect('flower-stand', 'flowers', 13.4, 13.6, 3.6, 1.1),
  rect('nonfood-cage', 'cage', 10.6, -1.5, 2.0, 7.7),
  // walls (store bounds; entrance gap is inside the south wall line, agents
  // spawn/despawn inside, so the wall polygon is solid for movement)
  rect('wall-north', 'wall', 0, -16.2, 47.4, 0.8),
  rect('wall-south', 'wall', 0, 16.2, 47.4, 0.8),
  rect('wall-west', 'wall', -23.2, 0, 0.8, 33.4),
  rect('wall-east', 'wall', 23.2, 0, 0.8, 33.4),
];
export const STORE_BOUNDS = { x: 22.55, zMin: -15.45, zMax: 15.45 };

/* Signed penetration of a circle into a polygon.
 * depth > 0 means the circle crosses the boundary (forbidden).
 * Returns depth + outward normal (direction to push the centre). */
export function circlePolygon(x, z, r, o) {
  const cx = clamp(x, o.x - o.w / 2, o.x + o.w / 2);
  const cz = clamp(z, o.z - o.d / 2, o.z + o.d / 2);
  const dx = x - cx, dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { depth: r - d, nx: dx / d, nz: dz / d };
  }
  // centre inside the polygon: push out through the nearest face
  const px = o.w / 2 - Math.abs(x - o.x), pz = o.d / 2 - Math.abs(z - o.z);
  if (px < pz) return { depth: r + px, nx: Math.sign(x - o.x) || 1, nz: 0 };
  return { depth: r + pz, nx: 0, nz: Math.sign(z - o.z) || 1 };
}
export function maxPenetration(x, z, r, obstacles = OBSTACLES) {
  let m = -Infinity, hit = null;
  for (const o of obstacles) {
    const c = circlePolygon(x, z, r, o);
    if (c.depth > m) { m = c.depth; hit = o; }
  }
  return { depth: m, obstacle: hit };
}
export const inObstacle = (x, z, pad = 0.3) =>
  OBSTACLES.some(o => Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(z - o.z) < o.d / 2 + pad);

/* Resolve one agent against every polygon: push-out + slide (kill the
 * into-wall velocity component). Iterates so corners between two fixtures
 * settle. Returns the deepest penetration found BEFORE resolving. */
export function resolvePolygons(a, obstacles = OBSTACLES, previousX, previousZ) {
  let worst = -Infinity;
  for (let iter = 0; iter < 4; iter++) {
    let any = false;
    for (const o of obstacles) {
      const c = circlePolygon(a.x, a.z, a.radius, o);
      if (iter === 0 && c.depth > worst) worst = c.depth;
      if (c.depth > 0) {
        any = true;
        a.x += c.nx * (c.depth + 0.001);
        a.z += c.nz * (c.depth + 0.001);
        const vn = a.vx * c.nx + a.vz * c.nz;
        if (vn < 0) { a.vx -= vn * c.nx; a.vz -= vn * c.nz; }
      }
    }
    a.x = clamp(a.x, -STORE_BOUNDS.x, STORE_BOUNDS.x);
    a.z = clamp(a.z, STORE_BOUNDS.zMin, STORE_BOUNDS.zMax);
    if (!any) break;
  }
  // visual circles (cart/basket ahead of body) must also stay out
  let movedByProp = false;
  for (let iter = 0; iter < 3; iter++) {
    let any = false;
    for (const c of (a.cart || a.basket || a.crate) ? visualCircles(a).slice(1) : []) {
      for (const o of obstacles) {
        const hit = circlePolygon(c.x, c.z, c.r, o);
        if (hit.depth > 0) { any = true; a.x += hit.nx * (hit.depth + 0.001); a.z += hit.nz * (hit.depth + 0.001); c.x += hit.nx * (hit.depth + 0.001); c.z += hit.nz * (hit.depth + 0.001); }
      }
    }
    if (!any) break;
    movedByProp = true;
  }
  // A prop correction can push the carrier into another fixture or even
  // through the outside face of a wall. Validate the entire footprint,
  // not just the body's centre, before accepting the solved transform.
  const inside = (x, z) => Math.abs(x) <= STORE_BOUNDS.x &&
    z >= STORE_BOUNDS.zMin && z <= STORE_BOUNDS.zMax;
  const props = a.cart || a.basket || a.crate ? visualCircles(a).slice(1) : [];
  const clearAt = (x, z) => inside(x, z) &&
    maxPenetration(x, z, a.radius, obstacles).depth <= 0.001 &&
    props.every(c => maxPenetration(x + c.x - a.x, z + c.z - a.z, c.r, obstacles).depth <= 0.001);
  if ((movedByProp || maxPenetration(a.x, a.z, a.radius, obstacles).depth > 0.001) && !clearAt(a.x, a.z)) {
    const cx = clamp(a.x, -STORE_BOUNDS.x, STORE_BOUNDS.x);
    const cz = clamp(a.z, STORE_BOUNDS.zMin, STORE_BOUNDS.zMax);
    if (Number.isFinite(previousX) && Number.isFinite(previousZ) && clearAt(previousX, previousZ)) {
      // A normal movement step cannot fit at the proposed pose. Prefer
      // the previous safe position over an eye-visible relocation.
      a.x = previousX; a.z = previousZ;
      a.vx = 0; a.vz = 0;
      return worst;
    }
    let best = clearAt(cx, cz) ? { x: cx, z: cz } : null;
    // Search around the corrected position, in small increments, for a
    // legal pose if alternating constraints cannot settle locally.
    for (let r = 0.25; r <= 6 && !best; r += 0.25) {
      let bestD = Infinity;
      for (let k = 0; k < 24; k++) {
        const ang = k / 24 * Math.PI * 2;
        const x = clamp(cx + Math.cos(ang) * r, -STORE_BOUNDS.x, STORE_BOUNDS.x);
        const z = clamp(cz + Math.sin(ang) * r, STORE_BOUNDS.zMin, STORE_BOUNDS.zMax);
        const d = Math.hypot(x - a.x, z - a.z);
        if (d < bestD && clearAt(x, z)) { bestD = d; best = { x, z }; }
      }
    }
    if (best) { a.x = best.x; a.z = best.z; }
    else { a.x = cx; a.z = cz; } // retain map bounds even in an impossible pose
  }
  return worst;
}
/* Swept movement: substep so a fast agent (4x speed) can never tunnel
 * through a shelf. Max 4 cm per substep, resolve after every substep. */
export function sweptMove(a, dt, obstacles = OBSTACLES) {
  const dist = Math.hypot(a.vx, a.vz) * dt;
  const steps = Math.max(1, Math.min(40, Math.ceil(dist / 0.04)));
  const sdt = dt / steps;
  let worst = -Infinity;
  for (let s = 0; s < steps; s++) {
    const x = a.x, z = a.z;
    a.x += a.vx * sdt; a.z += a.vz * sdt;
    const w = resolvePolygons(a, obstacles, x, z);
    if (w > worst) worst = w;
  }
  return worst;
}
/* ---- visual footprint: collision radius MUST cover what is drawn ----
 * Billboard plane width = height*0.52; opaque body is ~43% of cell width
 * front/back and ~66% side (stride), so visual half-width ~= 0.33*height
 * ~= 0.58m plane * 0.33... measured: body half-width <= 0.32m. Cart prop
 * is 0.95m wide pushed 0.62m ahead. Radii below cover body+prop+gap. */
export const AGENT_RADIUS = { staff: 0.38, customer: 0.38, basket: 0.44, cart: 0.56, crate: 0.5 };
export function visualCircles(a) {
  // Mirrors the real 3D prop extents in store3d.js placeProp():
  // cart handle 0.34 ahead, body to 1.29 ahead, 0.60 wide;
  // basket grip 0.33 right / 0.12 ahead, 0.46x0.32 body;
  // crate centre 0.29 ahead, 0.58x0.40 body.
  const fx = Math.sin(a.heading || 0), fz = Math.cos(a.heading || 0);
  const rx = -fz, rz = fx; // true right = forward x up (was mirrored: basket/collision on left, right arm crossed over)
  const cs = [{ x: a.x, z: a.z, r: a.visualHalfWidth || 0.32 }];
  if (a.cart) {
    cs.push({ x: a.x + fx * 0.52, z: a.z + fz * 0.52, r: 0.34 });
    cs.push({ x: a.x + fx * 0.95, z: a.z + fz * 0.95, r: 0.38 });
  } else if (a.basket) {
    cs.push({ x: a.x + rx * 0.33 + fx * 0.12, z: a.z + rz * 0.33 + fz * 0.12, r: 0.28 });
  } else if (a.crate) {
    cs.push({ x: a.x + fx * 0.29, z: a.z + fz * 0.29, r: 0.37 });
  }
  return cs;
}
export function visualOverlapPairs(agents) {
  let pairs = 0, maxOverlap = 0;
  for (let i = 0; i < agents.length; i++) for (let j = i + 1; j < agents.length; j++) {
    let hit = 0;
    for (const ca of visualCircles(agents[i])) for (const cb of visualCircles(agents[j])) {
      const ov = ca.r + cb.r - Math.hypot(cb.x - ca.x, cb.z - ca.z);
      if (ov > hit) hit = ov;
    }
    if (hit > 0.01) { pairs++; if (hit > maxOverlap) maxOverlap = hit; }
  }
  return { pairs, maxOverlap };
}

/* Hard agent-agent separation: circles may not overlap. Fixed agents
 * (front of queue, cashier at till) do not move; the other takes the full
 * push. Alternates with polygon resolution so nobody is pushed into a
 * shelf. Returns {pairs, maxOverlap} measured AFTER resolving. */
export function separateAgents(agents, obstacles = OBSTACLES) {
  for (let iter = 0; iter < 24; iter++) {
    let moved = false;
    for (let i = 0; i < agents.length; i++) for (let j = i + 1; j < agents.length; j++) {
      const a = agents[i], b = agents[j];
      if (Math.hypot(b.x - a.x, b.z - a.z) > a.radius + b.radius + 1.6) continue;
      // centre personal-space + every visual circle pair (body/cart/basket)
      const pairs = [[{ x: a.x, z: a.z, r: a.radius }, { x: b.x, z: b.z, r: b.radius }]];
      if (a.cart || a.basket || a.crate || b.cart || b.basket || b.crate)
        for (const ca of visualCircles(a)) for (const cb of visualCircles(b)) pairs.push([ca, cb]);
      for (const [ca, cb] of pairs) {
        const minD = ca.r + cb.r + 0.04;
        let dx = cb.x - ca.x, dz = cb.z - ca.z;
        let d = Math.hypot(dx, dz);
        if (d >= minD) continue;
        if (d < 1e-6) { dx = (i % 2 ? 1 : -1) * 0.01; dz = 0.01; d = Math.hypot(dx, dz); }
        const overlap = (minD - d) * 1.04 + 0.002, nx = dx / d, nz = dz / d;
        const aW = a.fixed ? 0 : 1, bW = b.fixed ? 0 : 1, tot = aW + bW;
        if (!tot) continue;
        moved = true;
        a.x -= nx * overlap * (aW / tot); a.z -= nz * overlap * (aW / tot);
        b.x += nx * overlap * (bW / tot); b.z += nz * overlap * (bW / tot);
        ca.x -= nx * overlap * (aW / tot); ca.z -= nz * overlap * (aW / tot);
        cb.x += nx * overlap * (bW / tot); cb.z += nz * overlap * (bW / tot);
      }
    }
    for (const a of agents) if (!a.fixed) {
      const x = a.x, z = a.z;
      resolvePolygons(a, obstacles);
      if (Math.hypot(a.x - x, a.z - z) > 0.001) moved = true;
    }
    if (!moved) break;
  }
  let pairs = 0, maxOverlap = 0, minDist = Infinity;
  for (let i = 0; i < agents.length; i++) for (let j = i + 1; j < agents.length; j++) {
    const a = agents[i], b = agents[j];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < minDist) minDist = d;
    const ov = a.radius + b.radius + 0.04 - d;
    if (ov > 0.005) { pairs++; if (ov > maxOverlap) maxOverlap = ov; }
  }
  return { pairs, maxOverlap, minDist };
}

/* ---------------- people parameters ---------------- */
export const DEPT_IDS = ['produce', 'bakery', 'dairy', 'meat', 'frozen', 'drinks'];
export const DEPT_PRICE = { produce: 2.4, bakery: 1.9, dairy: 2.8, meat: 6.5, frozen: 3.6, drinks: 2.2, promo: 4.2 };
export const DEPT_MARGIN = { produce: 0.32, bakery: 0.38, dairy: 0.26, meat: 0.22, frozen: 0.3, drinks: 0.34, promo: 0.12 };
export const SUBSTITUTE = { produce: 'frozen', bakery: 'dairy', dairy: 'bakery', meat: 'frozen', frozen: 'produce', drinks: 'dairy', promo: 'drinks' };
export function customerParams(rng) {
  const segment = rng() < 0.3 ? 'bargain' : rng() < 0.55 ? 'family' : rng() < 0.8 ? 'regular' : 'premium';
  const seg = {
    bargain: { budget: 18, sens: 1.5, promo: 0.85, basket: 5 },
    family: { budget: 55, sens: 0.9, promo: 0.55, basket: 11 },
    regular: { budget: 34, sens: 0.7, promo: 0.4, basket: 7 },
    premium: { budget: 85, sens: 0.35, promo: 0.2, basket: 8 },
  }[segment];
  const list = DEPT_IDS.filter(() => rng() < 0.55);
  if (!list.length) list.push(DEPT_IDS[(rng() * DEPT_IDS.length) | 0]);
  return {
    segment,
    budget: seg.budget * (0.7 + rng() * 0.7),
    priceSensitivity: seg.sens * (0.75 + rng() * 0.5),
    promoAffinity: clamp(seg.promo + (rng() - 0.5) * 0.3, 0, 1),
    patience: 45 + rng() * 150,          // seconds of queue wait tolerated
    speed: 0.95 + rng() * 0.65,          // m/s
    basketTarget: Math.max(2, Math.round(seg.basket * (0.55 + rng() * 0.55))),
    list,
    social: rng(),                        // talkativeness 0..1
    loyalty: rng(),
    impulse: rng(),
    timePressure: rng(),
    satisfaction: 0.72 + rng() * 0.2,
  };
}
export function staffParams(rng, role) {
  return {
    skill: 0.8 + rng() * 0.55,            // scan / refill speed multiplier
    fatigue: rng() * 0.15,
    friendliness: 0.4 + rng() * 0.6,
    role,
  };
}

/* ---------------- causal economy rules ----------------
 * Everything affects everything:
 * price -> footfall/basket/conversion; promo -> footfall + dept spike +
 * cannibalisation; stockout -> substitution/lost/satisfaction; queue wait
 * -> abandonment -> reputation -> future footfall; staff -> wait/restock
 * -> availability -> sales.
 *
 * Price response is literature-calibrated (elasticity.js / PRICE_ELASTICITY.md):
 * category demand is inelastic for staples (Andreyeva et al. 2010: food
 * |eps| 0.27-0.81; Green et al. 2013 BMJ: high-income cereals -0.43,
 * meat -0.60, poorer households respond more), discretionary lines are
 * elastic, the promo endcap uses the Nijs et al. (2001) median short-run
 * promo category elasticity -1.75, and reference-price loss aversion is
 * moderated (x1.25 increases / x0.85 decreases; Putler 1992 ratio ~2.4,
 * Bell & Lattin weaker). If window.FF_PRICE (elasticity.js) is loaded its
 * parameters win; otherwise these defaults — kept identical by test —
 * apply, so the brain stays deterministic and testable in node. */
export const DEPT_ELASTICITY = {
  produce: -0.64, bakery: -0.50, dairy: -0.59, meat: -0.72,
  frozen: -0.85, drinks: -0.79, promo: -1.75,
};
export const FOOTFALL_ELASTICITY = -0.55;   // trips vs uniform price level
export const PROMO_FOOTFALL_LIFT = 0.12;    // +12% trips in a promoted week
export const LOSS_AVERSION_UP = 1.25, GAIN_FACTOR_DOWN = 0.85;
const STORABLE_DEPT = { frozen: 0.85, drinks: 0.65, dairy: 0.25, meat: 0.3, produce: 0.1, bakery: 0.08, promo: 0.5 };

export function deptElasticity(dept, override) {
  if (override && typeof override === 'object' && isFinite(override[dept]))
    return override[dept];
  const ff = typeof globalThis !== 'undefined' ? globalThis.FF_PRICE : null;
  if (ff && ff.DEPT_ELASTICITY && isFinite(ff.DEPT_ELASTICITY[dept]))
    return ff.DEPT_ELASTICITY[dept];
  return DEPT_ELASTICITY[dept] != null ? DEPT_ELASTICITY[dept] : -0.6;
}
/* Constant-elasticity demand factor, asymmetric around the reference
 * price: demandFactor(-0.59, +10) ≈ 0.932, demandFactor(-0.59, -10) ≈ 1.054. */
export function demandFactor(eps, pct) {
  if (!isFinite(eps) || !isFinite(pct) || pct === 0) return 1;
  const e = eps * (pct > 0 ? LOSS_AVERSION_UP : GAIN_FACTOR_DOWN);
  return Math.pow(Math.max(0.05, 1 + pct / 100), e);
}
export function expectedDemandChangePct(dept, pct, override) {
  return (demandFactor(deptElasticity(dept, override), pct) - 1) * 100;
}
/* Individual sensitivity scales the category elasticity: family segment
 * (sens 0.9) is the reference shopper, bargain (1.5) reacts ~1.67x,
 * premium (0.35) ~0.39x — poorer/more price-focused households respond
 * more (Green et al. 2013). */
const sensNorm = params => clamp((params.priceSensitivity || 0.9) / 0.9, 0.3, 1.9);

export function footfallTarget(base, pricePct, promo, reputation = 0.75, footfallMul = 1, elasticityOverride) {
  const ff = typeof globalThis !== 'undefined' ? globalThis.FF_PRICE : null;
  let priceFactor;
  if (elasticityOverride && isFinite(elasticityOverride.footfallElasticity)) {
    priceFactor = demandFactor(elasticityOverride.footfallElasticity, pricePct);
  } else if (ff && typeof ff.footfallChangePct === 'function' && !elasticityOverride) {
    priceFactor = 1 + ff.footfallChangePct(pricePct, false) / 100;
  } else {
    priceFactor = demandFactor(FOOTFALL_ELASTICITY, pricePct);
  }
  const repFactor = 0.72 + reputation * 0.42;         // reputation 0..1
  return Math.round(clamp(base * priceFactor * (promo ? 1 + PROMO_FOOTFALL_LIFT : 1) * repFactor * footfallMul, 4, 34));
}
export function deptWeights(params, pricePct, promo, stock, elasticityOverride) {
  const w = {};
  const sens = sensNorm(params);
  for (const id of DEPT_IDS) {
    let v = params.list.includes(id) ? 2.6 : 0.55;
    /* uniform level: category elasticity, scaled by shopper sensitivity.
     * Staples (bakery/dairy) barely move; drinks/frozen move most. */
    v *= clamp(demandFactor(deptElasticity(id, elasticityOverride) * sens, pricePct), 0.35, 2.2);
    if (promo) v *= 0.90;   // visit-level cannibalisation (share of wallet);
                            // consumption cross-elasticity alone is ~0.95
    if (stock[id] < 18) v *= 0.45;                     // empty shelf repels
    w[id] = Math.max(0.02, v);
  }
  /* Promo endcap: -30% shelf price at eps -1.75 (Nijs median) is a ~1.7x
   * demand factor before affinity; stockpiling is in buyDecision qty. */
  w.promo = promo
    ? (0.4 + params.promoAffinity * 3.4) *
      clamp(demandFactor(deptElasticity('promo', elasticityOverride) * sens, -30), 0.5, 3) / 1.7
    : 0;
  return w;
}
export function pickDept(rng, weights) {
  let tot = 0; for (const k in weights) tot += weights[k];
  let r = rng() * tot;
  for (const k in weights) { r -= weights[k]; if (r <= 0) return k; }
  return 'produce';
}
/* Will this customer buy at the current price? Compare step.
 * pBuy is anchored at the reference (baseline) price and scaled by the
 * constant-elasticity demand factor for this department and shopper:
 * a +20% level cuts drinks conversion far more than bakery conversion.
 * qtyMultiplier > 1 on cuts for storable departments = stockpiling /
 * purchase acceleration (van Heerde et al. 2003: ~2/3 of a promo bump
 * is primary demand, much of it borrowed from future weeks). */
export function buyDecision(rng, params, dept, pricePct, promo, elasticityOverride) {
  const promoCut = dept === 'promo' && promo ? -30 : 0;
  const shelf = DEPT_PRICE[dept] * (1 + pricePct / 100) * (1 + promoCut / 100);
  const eps = deptElasticity(dept, elasticityOverride) * sensNorm(params);
  const effectivePct = (1 + pricePct / 100) * (1 + promoCut / 100) * 100 - 100;
  const p0 = clamp(0.70 + (params.loyalty || 0) * 0.10 - (params.priceSensitivity || 0.9) * 0.04, 0.52, 0.90);
  const factor = demandFactor(eps, effectivePct);
  const pBuy = clamp(p0 * factor, 0.04, 0.97);
  const qtyMultiplier = effectivePct < 0
    ? 1 + 0.35 * (STORABLE_DEPT[dept] || 0.3) * Math.min(30, -effectivePct) / 100
    : clamp(factor, 0.6, 1);
  return {
    buy: rng() < pBuy, shelfPrice: shelf, pBuy,
    elasticity: eps, demandChangePct: (factor - 1) * 100,
    referencePrice: DEPT_PRICE[dept], qtyMultiplier,
  };
}
/* Queue choice: shortest expected wait, not just shortest line.
 * waits[i] = expected seconds; returns till index + expected wait. */
export function chooseQueue(waits, openTills) {
  let best = 0;
  for (let t = 1; t < openTills; t++) if (waits[t] < waits[best]) best = t;
  return { till: best, wait: waits[best] };
}
export function abandonChance(waitedSec, patience, satisfaction) {
  if (waitedSec < patience * 0.55) return 0;
  return clamp((waitedSec / patience - 0.55) * 0.9 - (satisfaction - 0.6) * 0.25, 0, 0.85);
}
export function scanIntervalSec(cashier) {
  return 0.34 / Math.max(0.45, cashier.skill * (1 - cashier.fatigue * 0.45));
}
export function restockPriority(stock, promo) {
  let best = null, bestScore = -1;
  for (const k in stock) {
    if (k === 'promo' && !promo) continue;
    const score = (100 - stock[k]) * (0.6 + (DEPT_MARGIN[k] || 0.25));
    if (score > bestScore) { bestScore = score; best = k; }
  }
  return best;
}
export function marginRate(pricePct, promoShare) {
  return clamp(0.27 + pricePct * 0.0035 - promoShare * 0.13, 0.05, 0.5);
}
export const TALK_LINES = [
  'Szia! Láttad az akciót?', 'Friss a kenyér ma?', 'Elnézést, hol a tej?',
  'Jó árak vannak ma!', 'Sok a sor a kasszánál…', 'Ez a sajt nagyon finom!',
  'Gyönyörű a zöldség!', 'Köszi, szép napot!', 'Megéri az akciós!',
  'Hosszú a sor, de gyorsan halad.', 'Új a LÉDA? Szép lett!', 'A pékség illata…',
];

/* ---------------- congestion / crowd flow ----------------
 * László 2026-12-21 screenshots: shoppers jammed solid in a gondola
 * aisle, carts visually overlapping. Root causes fixed here + store3d:
 * queue tails ran INTO gondola polygons, browse spots were unreserved
 * random points, avoidance had no priority/yield (everyone pushed),
 * no lane discipline, talkers stopped mid-aisle, spawn had no throttle.
 * Right-hand traffic everywhere: anatomical right of forward (fx,fz)
 * is (-fz,fx) — the same convention visualCircles uses for the basket. */
export const AISLE_CENTERS = [-15.3, -9, -3, 3];   // vertical gondola aisles
export const QUEUE_AISLE_X = [-15.3, -9, -3, 3];   // queue tail per till
export function effectiveRadius(a) {
  return a.radius + (a.cart ? 0.38 : (a.basket || a.crate) ? 0.16 : 0);
}
export function agentPriority(a) {
  if (a.fixed || a.state === 'talk') return 100;
  if (a.staff && a.role === 'manager') return 90;
  if (a.state === 'queue' && a.slot === 0) return 85;
  if (a.staff) return 72;
  if (a.state === 'exit') return 68;
  if (a.state === 'queue') return 62 - Math.min(20, (a.slot || 0) * 2);
  if (a.state === 'pack') return 66;
  return 45 + (a.cart ? 6 : 0);   // carts are harder to manoeuvre: yield less
}
/* Queue geometry: head at the till, tail bends into the nearest aisle
 * CENTRE and runs north up it. The old straight line (x=till-0.55)
 * put slots >=4 inside gondola polygons for tills -5 and 0, so
 * polygon resolution shoved queued carts sideways into the aisle jam.
 * Aisle-centre tails leave both traffic lanes (±0.82m) passable. */
export const QUEUE_CAPACITY = 13;
export function queueSlot(till, slot) {
  const headX = TILLS_X[till] - 0.55, aisleX = QUEUE_AISLE_X[till];
  const z = 7.93 - slot * 1.70;
  if (slot === 0) return { x: headX, z };
  if (slot === 1) return { x: lerp(headX, aisleX, 0.55), z };
  return { x: aisleX, z };
}
/* Lane discipline: in a vertical aisle, northbound keeps east lane,
 * southbound west lane (right-hand traffic); in the south cross-aisle
 * eastbound keeps south lane, westbound north lane. Returns a steer
 * vector to add to the desired direction; fades out near the waypoint
 * so final approach to a shelf/queue slot is not fought. */
export function laneSteer(a, dirx, dirz, waypointDist = 99, agents = []) {
  if (waypointDist < 1.7) return { sx: 0, sz: 0 };
  const fade = clamp((waypointDist - 1.7) / 1.6, 0, 1);
  if (Math.abs(dirz) > 0.62 && a.z > -10.2 && a.z < 4.4) {
    let centre = null, best = 1e9;
    for (const c of AISLE_CENTERS) { const d = Math.abs(a.x - c); if (d < best) { best = d; centre = c; } }
    if (centre != null && best < 1.95) {
      let laneX = centre + (dirz < 0 ? 0.82 : -0.82);
      /* Browser parked at a shelf ahead: shift BOTH lanes away from
       * them (zipper merge) instead of lane discipline fighting the
       * avoidance steer and pinning traffic against the browser. */
      for (const o of agents) {
        if (o === a || Math.abs(o.z - a.z) > 4.6) continue;
        const still = o.fixed || Math.hypot(o.vx || 0, o.vz || 0) < 0.12;
        const off = o.x - centre;
        if (still && Math.abs(off) > 0.55 && Math.abs(off) < 1.85 &&
            (o.z - a.z) * dirz > -1.2) {
          laneX = clamp(laneX - Math.sign(off) * 0.78, centre - 1.08, centre + 1.08);
          break;
        }
      }
      return { sx: clamp((laneX - a.x) * 1.05, -1.15, 1.15) * fade, sz: 0 };
    }
  }
  if (Math.abs(dirx) > 0.62 && a.z > 3.9 && a.z < 9.2 && a.x > -19 && a.x < 15) {
    const laneZ = dirx > 0 ? 7.05 : 5.45;
    return { sx: 0, sz: clamp((laneZ - a.z) * 0.85, -1, 1) * fade };
  }
  return { sx: 0, sz: 0 };
}
export function inGondolaAisle(x, z) {
  return z > -9.8 && z < 3.9 && AISLE_CENTERS.some(c => Math.abs(x - c) < 1.85);
}
export function localDensity(a, agents, r = 2.4) {
  let n = 0;
  for (const o of agents) if (o !== a && Math.hypot(o.x - a.x, o.z - a.z) < r) n++;
  return n;
}
/* Browse-spot reservation: score candidate shelf spots by clearance
 * from other agents AND their destinations, so two shoppers are not
 * sent to the same random point to shove each other at the shelf. */
export function chooseBrowseSpot(candidates, agents, self) {
  let best = candidates[0], bestScore = -Infinity;
  for (const c of candidates) {
    let minD = Infinity;
    for (const o of agents) {
      if (o === self) continue;
      minD = Math.min(minD, Math.hypot(o.x - c.x, o.z - c.z));
      if (o.tx != null) minD = Math.min(minD, Math.hypot(o.tx - c.x, o.tz - c.z) + 0.25);
    }
    const score = Math.min(minD, 3) - (inObstacle(c.x, c.z, 0.55) ? 5 : 0);
    if (score > bestScore) { bestScore = score; best = c; best.clearance = minD; }
  }
  return best;
}
export function spawnClear(x, z, agents, r = 1.55) {
  return !agents.some(o => Math.hypot(o.x - x, o.z - z) < r);
}
/* Deadlock resolution choice: sidestep to the side with more clearance
 * (checked against polygons + neighbours), or yield in place. Lower
 * priority agents move aside; the wait is staggered by id so a whole
 * jam does not restart in lockstep. */
export function deadlockAction(a, agents, attempt = 1) {
  const fx = Math.sin(a.heading || 0), fz = Math.cos(a.heading || 0);
  const rx = -fz, rz = fx;
  const clear = (x, z) => {
    if (maxPenetration(x, z, a.radius).depth > -0.05) return -10;
    let m = Infinity;
    for (const o of agents) if (o !== a) m = Math.min(m, Math.hypot(o.x - x, o.z - z));
    return m;
  };
  const side = attempt % 2 ? 1 : -1;
  const cands = [side, -side].map(s => ({
    x: a.x + rx * s * 1.05 - fx * 0.35, z: a.z + rz * s * 1.05 - fz * 0.35, s,
  }));
  cands.forEach(c => { c.clear = clear(c.x, c.z); });
  cands.sort((p, q) => q.clear - p.clear);
  const wait = 0.55 + ((a.id || 0) % 5) * 0.22;
  if (cands[0].clear > 0.85) return { type: 'sidestep', x: cands[0].x, z: cands[0].z, wait };
  return { type: 'yield', wait: wait + 0.5 };
}

/* Predictive avoidance: velocity-obstacle style with cart footprint,
 * priority yield and right-hand lane discipline. The lower-priority
 * agent (or higher id on a tie) slows right down and steers to its
 * right; the other proceeds — symmetry-breaking is what unjams a
 * head-on aisle meeting instead of both pushing into each other. */
export function avoidance(a, agents, dirx, dirz) {
  let sx = 0, sz = 0, speedFactor = 1, yielding = false;
  const rx = -dirz, rz = dirx; // anatomical right (matches basket side)
  const myPri = agentPriority(a);
  const mySpeed = Math.hypot(a.vx || 0, a.vz || 0);
  const look = 1.55 + mySpeed * 0.85 + (a.cart ? 0.55 : 0);
  let neighbours = 0;
  for (const o of agents) {
    if (o === a) continue;
    const ox = o.x - a.x, oz = o.z - a.z;
    const dist = Math.hypot(ox, oz);
    if (dist < 2.4) neighbours++;
    /* Lateral passing clearance is body/cart WIDTH (~1.2m centre to
     * centre for two carts in opposite lanes 1.64m apart = clear).
     * Using longitudinal cart length here made every lane pass look
     * like a collision and steered people into the shelves. */
    const minD = a.radius + o.radius + 0.08;
    if (dist > minD + look || dist < 1e-6) continue;
    const ahead = (ox * dirx + oz * dirz) / dist;
    const lateral = (ox * rx + oz * rz) / dist;
    const latM = Math.abs(ox * rx + oz * rz);        // lateral metres
    const rvx = (o.vx || 0) - (a.vx || 0), rvz = (o.vz || 0) - (a.vz || 0);
    const rv2 = rvx * rvx + rvz * rvz;
    const tca = rv2 > 1e-6 ? clamp(-(ox * rvx + oz * rvz) / rv2, 0, 1.1) : 0;
    const closeD = Math.hypot(ox + rvx * tca, oz + rvz * tca);
    const oSpeed = Math.hypot(o.vx || 0, o.vz || 0);
    const headOn = ((o.vx || 0) * dirx + (o.vz || 0) * dirz) < -0.25 ||
      (o.heading != null && Math.cos(o.heading) * dirz + Math.sin(o.heading) * dirx < -0.55 && oSpeed > 0.15);
    const sameDir = oSpeed > 0.15 && ((o.vx || 0) * dirx + (o.vz || 0) * dirz) > 0.25;
    const iYield = myPri < agentPriority(o) - 4 ||
      (Math.abs(myPri - agentPriority(o)) <= 4 && (a.id || 0) > (o.id || 0));
    if (ahead > 0.30 && closeD < minD + 0.40) {
      const urgency = clamp((minD + look - dist) / look, 0, 1);
      const side = lateral > 0.30 ? -1 : 1;
      // steer only as much as the missing lateral clearance requires
      const need = clamp(1.18 - latM, 0.10, 1);
      const steer = urgency * need * (iYield ? 1.45 : 0.72);
      sx += rx * side * steer; sz += rz * side * steer;
      if (sameDir) {
        // following: longitudinal gap must cover my cart + their body
        const wantGap = 1.08 + (a.cart ? 0.62 : 0) + (o.cart ? 0.22 : 0);
        if (latM < 0.85 && dist < wantGap + 0.85)
          speedFactor = Math.min(speedFactor, clamp((dist - wantGap * 0.72) / 0.85, 0.08, 1));
      } else if (latM > 0.92) {
        speedFactor = Math.min(speedFactor, 0.82);   // lanes already clear: keep flowing
      } else if (Math.abs(lateral) < 0.68 || closeD < minD) {
        const gapFactor = clamp((dist - minD * 0.78) / 1.05, 0.06, 1);
        if (headOn && iYield) { speedFactor = Math.min(speedFactor, Math.max(0.10, gapFactor * 0.55)); yielding = true; }
        else if (headOn) speedFactor = Math.min(speedFactor, Math.max(0.5, gapFactor));
        else speedFactor = Math.min(speedFactor, Math.max(0.22, gapFactor));
      }
    } else if (dist < minD + 0.30) {
      sx -= ox / dist * 0.75; sz -= oz / dist * 0.75;
    }
  }
  if (neighbours > 4) speedFactor *= clamp(1 - (neighbours - 4) * 0.10, 0.55, 1);
  return { sx, sz, speedFactor, yielding };
}
