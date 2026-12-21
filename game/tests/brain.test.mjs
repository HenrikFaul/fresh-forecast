/* Intelligence engine tests: collision polygons, swept movement (no
 * tunneling at 4x), hard separation, 5-minute soak with random walkers,
 * and causal economy response (price/promo/queue/staff). */
import {
  OBSTACLES, sweptMove, separateAgents, resolvePolygons, maxPenetration,
  customerParams, staffParams, footfallTarget, deptWeights, buyDecision,
  chooseQueue, abandonChance, scanIntervalSec, restockPriority, marginRate,
  mulberry, inObstacle, AGENT_RADIUS, visualOverlapPairs, avoidance, visualCircles, STORE_BOUNDS,
} from '../brain.js';

let fail = 0, total = 0;
function check(name, ok, detail = '') {
  total++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fail++;
}

/* --- swept collision: fast agent fired at a gondola must not tunnel --- */
{
  const a = { x: -9, z: -3, vx: 24, vz: 0, radius: 0.3, fixed: false }; // 4x+ speed
  let worst = -Infinity;
  for (let i = 0; i < 120; i++) { const w = sweptMove(a, 1 / 60); worst = Math.max(worst, w); }
  check('swept: no tunneling through gondola at high speed', a.x < -6 - 1.15, 'x=' + a.x.toFixed(2));
  check('swept: penetration resolved to <=0', maxPenetration(a.x, a.z, a.radius).depth <= 0.001,
    'depth=' + maxPenetration(a.x, a.z, a.radius).depth.toFixed(4));
}
{
  // diagonal into a corner between gondola and freezer island
  const a = { x: -15, z: 6, vx: -14, vz: -14, radius: 0.4, fixed: false };
  for (let i = 0; i < 180; i++) sweptMove(a, 1 / 60);
  check('swept: corner slide stays outside polygons',
    maxPenetration(a.x, a.z, a.radius).depth <= 0.001, `pos=${a.x.toFixed(2)},${a.z.toFixed(2)}`);
}
{
  // every obstacle: agent spawned at its centre is pushed fully out
  let ok = true;
  for (const o of OBSTACLES) {
    const a = { x: o.x, z: o.z, vx: 0, vz: 0, radius: 0.3, fixed: false };
    resolvePolygons(a);
    if (maxPenetration(a.x, a.z, a.radius).depth > 0.001) ok = false;
  }
  check('polygons: centre-spawn pushed out of all ' + OBSTACLES.length + ' fixtures/walls', ok);
}

/* A fixture correction can cause a new shopper overlap. Resolve again
 * before returning rather than allowing a rendered frame of clipping. */
{
  const blocked = {x:-6,z:-3,vx:0,vz:0,radius:0.32};
  const nearby = {x:-4.3,z:-3,vx:0,vz:0,radius:0.32};
  const result = separateAgents([blocked,nearby]);
  check('fixture recovery and overlap resolution settle in the same call',
    result.pairs === 0 && result.minDist > 0.63);
}
{
  for (const [label,x,z,heading] of [
    ['pallet', -18.854117626, 7.578553595, 2.953055825],
    ['rear fridge', 6.670521962, -14.653477435, 3.052154756],
    ['corral and east wall', 21.70532404, 12.414688833, 4.270880927],
  ]) {
    const a = {x,z,heading,cart:true,radius:AGENT_RADIUS.cart,vx:0,vz:0};
    resolvePolygons(a);
    const bounds = Math.abs(a.x) <= STORE_BOUNDS.x && a.z >= STORE_BOUNDS.zMin && a.z <= STORE_BOUNDS.zMax;
    const depth = Math.max(...visualCircles(a).map(c=>maxPenetration(c.x,c.z,c.r).depth));
    check('whole cart and carrier cleared after '+label,bounds&&depth<=0.001,'depth='+depth.toFixed(3));
  }
}

/* --- 5-minute soak: 30 random walkers, all speeds, invariants every step --- */
{
  const rng = mulberry(4242);
  const agents = [];
  for (let i = 0; i < 30; i++) {
    let x, z, guard = 0;
    do { x = -21 + rng() * 42; z = -14 + rng() * 28; } while (inObstacle(x, z, 0.65) && guard++ < 200);
    agents.push({
      x, z, vx: 0, vz: 0, radius: i % 3 ? AGENT_RADIUS.customer : AGENT_RADIUS.cart, fixed: false,
      cart: i % 3 === 0, heading: 0, visualHalfWidth: 0.32,
      tx: x, tz: z, speed: 0.9 + rng() * 0.8,
    });
  }
  let penEvents = 0, overlapSteps = 0, maxPen = 0;
  const dt = 1 / 60, steps = 5 * 60 * 60; // 5 sim-minutes
  for (let s = 0; s < steps; s++) {
    const speedMul = [1, 2, 4][(s / 3600 | 0) % 3]; // rotate 1x/2x/4x each minute
    for (const a of agents) {
      const d = Math.hypot(a.tx - a.x, a.tz - a.z);
      if (d < 0.4) {
        let guard = 0;
        do { a.tx = -21 + rng() * 42; a.tz = -14 + rng() * 28; }
        while (inObstacle(a.tx, a.tz, 0.65) && guard++ < 200);
      } else {
        a.heading = Math.atan2(a.tx - a.x, a.tz - a.z);
        a.vx = (a.tx - a.x) / d * a.speed * speedMul;
        a.vz = (a.tz - a.z) / d * a.speed * speedMul;
      }
      const w = sweptMove(a, dt);
      if (w > 0.05) { penEvents++; maxPen = Math.max(maxPen, w); }
    }
    const sep = separateAgents(agents);
    if (sep.pairs > 0) overlapSteps++;
    if (s % 600 === 0) {
      for (const a of agents) {
        if (maxPenetration(a.x, a.z, a.radius).depth > 0.005) penEvents++;
      }
    }
  }
  const sep = separateAgents(agents);
  check('soak 5min: penetration events (deep) = 0', penEvents === 0, 'events=' + penEvents + ' maxPen=' + maxPen.toFixed(3));
  check('soak 5min: agent overlap pairs after separation = 0', sep.pairs === 0,
    'pairs=' + sep.pairs + ' overlapSteps=' + overlapSteps + '/' + steps);
  check('soak 5min: min agent distance sane', sep.minDist > 0.7, 'minDist=' + sep.minDist.toFixed(2));
  const vo = visualOverlapPairs(agents);
  check('soak 5min: VISUAL overlap pairs (body+cart circles) = 0', vo.pairs === 0,
    'pairs=' + vo.pairs + ' maxOverlap=' + vo.maxOverlap.toFixed(3));
}

/* --- economy causal response --- */
{
  const base = 17;
  check('price down -> footfall up', footfallTarget(base, -20, false) > footfallTarget(base, 0, false));
  check('price up -> footfall down', footfallTarget(base, 20, false) < footfallTarget(base, 0, false));
  check('promo -> footfall up', footfallTarget(base, 0, true) > footfallTarget(base, 0, false));
  check('reputation up -> footfall up', footfallTarget(base, 0, false, 0.95) > footfallTarget(base, 0, false, 0.3));

  const rng = mulberry(7);
  const bargain = customerParams(mulberry(3));
  const stock = { produce: 80, bakery: 80, dairy: 80, meat: 80, frozen: 80, drinks: 80, promo: 80 };
  const wPromo = deptWeights(bargain, 0, true, stock);
  const wNo = deptWeights(bargain, 0, false, stock);
  check('promo -> promo demand spike', wPromo.promo > 0.5 && wNo.promo === 0, 'w=' + wPromo.promo.toFixed(2));
  check('promo cannibalises other departments', wPromo.dairy < wNo.dairy);
  const wEmpty = deptWeights(bargain, 0, false, { ...stock, dairy: 5 });
  check('empty shelf repels demand', wEmpty.dairy < wNo.dairy);

  // buy decision: cheaper -> more buys (Monte Carlo, seeded)
  const buyRate = price => {
    const r = mulberry(99); let n = 0;
    for (let i = 0; i < 2000; i++) if (buyDecision(r, bargain, 'meat', price, false).buy) n++;
    return n / 2000;
  };
  check('price down -> buy rate up', buyRate(-20) > buyRate(20),
    buyRate(-20).toFixed(2) + ' vs ' + buyRate(20).toFixed(2));

  check('queue choice picks fastest till', chooseQueue([120, 30, 90, 10], 2).till === 1);
  check('abandonment rises with wait / low patience',
    abandonChance(180, 60, 0.7) > abandonChance(40, 60, 0.7) &&
    abandonChance(120, 40, 0.7) > abandonChance(120, 200, 0.7));
  const fresh = staffParams(mulberry(5), 'cashier');
  const tired = { ...fresh, fatigue: 0.9 };
  check('fatigue slows scanning', scanIntervalSec(tired) > scanIntervalSec(fresh));
  check('restock priority = emptiest high-margin dept',
    restockPriority({ produce: 90, bakery: 10, dairy: 50, meat: 50, frozen: 50, drinks: 50, promo: 50 }, true) === 'bakery');
  check('margin: price up helps, promo share hurts',
    marginRate(20, 0) > marginRate(0, 0) && marginRate(0, 0.8) < marginRate(0, 0));

  // deterministic params
  const p1 = customerParams(mulberry(123)), p2 = customerParams(mulberry(123));
  check('customer params deterministic + complete',
    JSON.stringify(p1) === JSON.stringify(p2) &&
    p1.budget > 0 && p1.patience > 0 && p1.list.length > 0 && p1.social >= 0);
}

console.log(`\nbrain: ${total - fail}/${total} OK`);
if (fail) process.exit(1);

/* --- visual footprint + predictive avoidance --- */
{
  const a = { x: 0, z: 0, vx: 0, vz: 1.2, radius: AGENT_RADIUS.cart, cart: true, heading: 0, visualHalfWidth: 0.32 };
  const b = { x: 0, z: 2.2, vx: 0, vz: -1.2, radius: AGENT_RADIUS.customer, heading: Math.PI, visualHalfWidth: 0.32 };
  const av = avoidance(a, [a, b], 0, 1);
  check('avoidance: head-on meeting steers sideways', Math.abs(av.sx) > 0.1, 'sx=' + av.sx.toFixed(2));
  const c = { x: 0, z: 1.15, vx: 0, vz: 0.4, radius: AGENT_RADIUS.customer, heading: 0, visualHalfWidth: 0.32 };
  const av2 = avoidance(a, [a, c], 0, 1);
  check('avoidance: following slower person slows down', av2.speedFactor < 0.85, 'sf=' + av2.speedFactor.toFixed(2));
  check('radii cover visual footprint', AGENT_RADIUS.cart >= 0.55 && AGENT_RADIUS.customer >= 0.36);
  // Basket hangs in the RIGHT hand: facing +Z (heading 0) the anatomical
  // right side is -X in right-handed coords. Mirrored sign = crossed arms.
  const bk = { x: 0, z: 0, heading: 0, basket: true, visualHalfWidth: 0.32 };
  const bc = visualCircles(bk)[1];
  check('basket on anatomical right (no crossed arm)', bc.x < -0.3 && bc.z > 0.1,
    'basket circle x=' + bc.x.toFixed(2) + ' z=' + bc.z.toFixed(2));
  const bk2 = { x: 0, z: 0, heading: Math.PI / 2, basket: true, visualHalfWidth: 0.32 };
  const bc2 = visualCircles(bk2)[1]; // facing +X, right side is +Z
  check('basket right side rotates with heading', bc2.z > 0.3 && bc2.x > 0.1,
    'x=' + bc2.x.toFixed(2) + ' z=' + bc2.z.toFixed(2));
}

/* --- congestion: lanes, queue geometry, yield, deadlock, browse/spawn --- */
{
  const { laneSteer, queueSlot, QUEUE_CAPACITY, deadlockAction, chooseBrowseSpot, spawnClear,
    inGondolaAisle } = await import('../brain.js');
  const north = { x: -3, z: 0, heading: Math.PI, radius: 0.56, cart: true, id: 1, state: 'shop', vx: 0, vz: -1 };
  const south = { x: -3, z: 0, heading: 0, radius: 0.56, cart: true, id: 2, state: 'shop', vx: 0, vz: 1 };
  check('lane: northbound steers east lane', laneSteer(north, 0, -1, 8, []).sx > 0.3);
  check('lane: southbound steers west lane', laneSteer(south, 0, 1, 8, []).sx < -0.3);
  let invalid = 0;
  for (let t = 0; t < 4; t++) {
    const line = Array.from({length:QUEUE_CAPACITY}, (_,index)=>({
      ...queueSlot(t,index), heading:0, cart:true, radius:AGENT_RADIUS.cart, visualHalfWidth:0.34,
    }));
    invalid += visualOverlapPairs(line).pairs;
    for(const a of line)for(const circle of [{...a,r:a.radius},...visualCircles(a)]){
      if(Math.abs(circle.x)+circle.r>STORE_BOUNDS.x||
         circle.z-circle.r<STORE_BOUNDS.zMin||circle.z+circle.r>STORE_BOUNDS.zMax||
         maxPenetration(circle.x,circle.z,circle.r).depth>0)invalid++;
    }
  }
  check('all 52 assigned spots keep whole facing carts in bounds and clear of fixtures and neighbours',invalid===0,'violations='+invalid);
  // head-on yield: lower priority (higher id, same state) slows more
  const a1 = { id: 1, x: -3.82, z: 0, vx: 0, vz: 1.2, heading: 0, radius: AGENT_RADIUS.cart, cart: true, state: 'shop' };
  const a2 = { id: 2, x: -3.82, z: 2.0, vx: 0, vz: -1.2, heading: Math.PI, radius: AGENT_RADIUS.cart, cart: true, state: 'shop' };
  const av1 = avoidance(a1, [a1, a2], 0, 1), av2 = avoidance(a2, [a1, a2], 0, -1);
  check('avoidance: head-on symmetry broken by yield priority',
    av2.speedFactor < av1.speedFactor && av2.yielding, `sf ${av1.speedFactor.toFixed(2)} vs ${av2.speedFactor.toFixed(2)}`);
  const act = deadlockAction(a1, [a1, a2], 1);
  check('deadlock: sidestep/yield action with staggered wait',
    (act.type === 'sidestep' || act.type === 'yield') && act.wait > 0.4, act.type);
  const spot = chooseBrowseSpot([{ x: 4.22, z: -2 }, { x: 4.22, z: 1 }],
    [{ x: 4.22, z: -2, tx: 4.22, tz: -2 }], a1);
  check('browse reservation picks clear shelf spot', spot.z === 1 && spot.clearance > 2);
  check('spawn throttle clearance', !spawnClear(16, 14.7, [{ x: 16.4, z: 14.7 }]) &&
    spawnClear(16, 14.7, [{ x: 19, z: 14.7 }]));
  check('aisle detection', inGondolaAisle(-3, 0) && !inGondolaAisle(-3, 6));
}
/* Congestion soak: 27 shoppers (mostly carts) looping both ways in
 * 3 gondola aisles + 3 stationary browsers at the drinks shelf.
 * Before the flow fix this jammed (stuck ~300 agent-sec, 40 arrivals
 * in 60s in the same harness); lanes+yield+zipper merge must flow. */
{
  const { laneSteer, deadlockAction } = await import('../brain.js');
  const rng = mulberry(777), agents = []; let id = 1;
  for (const cx of [-9, -3, 3]) for (let i = 0; i < 9; i++) {
    const north = i % 2 === 0, cart = i % 3 !== 2;
    agents.push({ id: id++, cx, x: cx + (rng() - 0.5) * 1.6, z: -8.5 + i * 1.45,
      vx: 0, vz: 0, heading: north ? Math.PI : 0,
      radius: cart ? AGENT_RADIUS.cart : AGENT_RADIUS.customer, cart,
      visualHalfWidth: 0.32, speed: 1.0 + rng() * 0.55, state: 'shop',
      tx: cx + (north ? 0.82 : -0.82), tz: north ? -10.6 : 5.6, arrivals: 0, stuck: 0, deadlockN: 0 });
  }
  for (let i = 0; i < 3; i++) agents.push({ id: id++, x: 4.22, z: -6.5 + i * 3.6,
    vx: 0, vz: 0, heading: Math.PI, radius: AGENT_RADIUS.cart, cart: true,
    visualHalfWidth: 0.32, speed: 0, state: 'shop', fixed: true,
    tx: 4.22, tz: -6.5 + i * 3.6, arrivals: 0 });
  let stuckSec = 0, overlapSteps = 0, pen = 0, deadlocks = 0;
  const dt = 1 / 30, steps = 60 * 30;
  for (let s = 0; s < steps; s++) {
    for (const a of agents) { a.px = a.x; a.pz = a.z; }
    for (const a of agents) {
      if (a.fixed) { a.vx = a.vz = 0; continue; }
      if (a.yieldWait > 0) { a.yieldWait -= dt; a.vx *= 0.8; a.vz *= 0.8; sweptMove(a, dt); continue; }
      let tx = a.sidestep ? a.sx : a.tx, tz = a.sidestep ? a.sz : a.tz;
      let d = Math.hypot(tx - a.x, tz - a.z);
      if (d < 0.55) {
        if (a.sidestep) a.sidestep = false;
        else { a.arrivals++; a.tz = a.tz < 0 ? 5.6 : -10.6; a.tx = a.cx + (a.tz < 0 ? 0.82 : -0.82); }
        tx = a.tx; tz = a.tz; d = Math.hypot(tx - a.x, tz - a.z);
      }
      let dx = (tx - a.x) / d, dz = (tz - a.z) / d;
      const lane = laneSteer(a, dx, dz, d, agents); dx += lane.sx; dz += lane.sz;
      const av = avoidance(a, agents, dx, dz); dx += av.sx; dz += av.sz;
      const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
      const des = a.speed * av.speedFactor, k = 1 - Math.exp(-dt * 5);
      a.vx += (dx * des - a.vx) * k; a.vz += (dz * des - a.vz) * k;
      a.heading = Math.atan2(a.vx, a.vz);
      if (sweptMove(a, dt) > 0.05) pen++;
    }
    if (separateAgents(agents).pairs) overlapSteps++;
    for (const a of agents) {
      if (a.fixed) continue;
      const disp = Math.hypot(a.x - a.px, a.z - a.pz) / dt;
      if (disp < 0.09 && !(a.yieldWait > 0)) { a.stuck += dt; stuckSec += dt; }
      else a.stuck = Math.max(0, a.stuck - dt * 2);
      if (a.stuck > 2.4 && s - (a.deadAt || -9999) > 105) {
        a.deadAt = s; a.stuck = 0; a.deadlockN++; deadlocks++;
        const act = deadlockAction(a, agents, a.deadlockN);
        if (act.type === 'sidestep' && a.deadlockN % 3) {
          a.sidestep = true; a.sx = act.x; a.sz = act.z; a.yieldWait = act.wait * 0.4;
        } else a.yieldWait = act.wait;
      }
    }
  }
  const arrivals = agents.reduce((n, a) => n + a.arrivals, 0);
  const vo = visualOverlapPairs(agents);
  check('congestion soak 60s: throughput (arrivals >= 70)', arrivals >= 70, 'arrivals=' + arrivals);
  check('congestion soak: stuck agent-seconds low (<70)', stuckSec < 70, 'stuck=' + stuckSec.toFixed(1));
  check('congestion soak: no penetration / visual overlap at end',
    pen === 0 && vo.pairs === 0, `pen=${pen} vo=${vo.pairs} deadlocks=${deadlocks} overlapSteps=${overlapSteps}`);
  console.log(`congestion soak: arrivals=${arrivals} stuckSec=${stuckSec.toFixed(1)} deadlocks=${deadlocks}`);
}
console.log(`\nbrain+congestion: ${total - fail}/${total} OK`);
if (fail) process.exit(1);
