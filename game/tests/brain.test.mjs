/* Intelligence engine tests: collision polygons, swept movement (no
 * tunneling at 4x), hard separation, 5-minute soak with random walkers,
 * and causal economy response (price/promo/queue/staff). */
import {
  OBSTACLES, sweptMove, separateAgents, resolvePolygons, maxPenetration,
  customerParams, staffParams, footfallTarget, deptWeights, buyDecision,
  chooseQueue, abandonChance, scanIntervalSec, restockPriority, marginRate,
  mulberry, inObstacle, AGENT_RADIUS, visualOverlapPairs, avoidance, visualCircles,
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
