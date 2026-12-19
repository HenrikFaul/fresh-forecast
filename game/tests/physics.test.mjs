import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../physics.js');

// Same solids as app.js STORE_SOLIDS.
const DEPT = [[0.55,0.5],[3.55,0.5],[6.55,0.5],[0.55,2.95],[3.55,2.95],[6.55,2.95]];
const SOLIDS = DEPT.map(([x,y]) => [x,y,2.3,0.8])
  .concat([[3.55,4.85,1.8,0.6],[0.15,5.75,1.75,0.95],[2.05,5.9,0.8,0.75]])
  .concat([0,1,2,3].map(i => [5.95+i,5.6,0.85,0.9]));

function agent(id, x, y, tx, ty, extra = {}) {
  return { id, x, y, tx, ty, vx: 0, vy: 0, radius: 0.29, speed: 0.85,
    wait: 0, staff: false, role: 'customer', seed: id / 97, ...extra };
}
function run(agents, seconds, onStep) {
  let worst = { overlaps: 0, minDist: Infinity };
  const steps = Math.round(seconds * 60);
  for (let s = 0; s < steps; s++) {
    const m = P.step(agents, SOLIDS, 1 / 60);
    if (s > 30) { // after settle-in
      worst.overlaps = Math.max(worst.overlaps, m.overlaps);
      worst.minDist = Math.min(worst.minDist, m.minDist);
    }
    if (onStep) onStep(s, agents);
  }
  return worst;
}

test('spawn points are spread along the door, never stacked', () => {
  const pts = Array.from({ length: 5 }, (_, i) => P.spawnPoint(i));
  for (let i = 0; i < pts.length; i++)
    for (let k = i + 1; k < pts.length; k++)
      assert.ok(Math.hypot(pts[i].x - pts[k].x, pts[i].y - pts[k].y) > 0.2,
        `spawn ${i}/${k} too close`);
});

test('queue slots keep 0.62 spacing and stay out of fixtures', () => {
  for (let till = 0; till < 4; till++) {
    let prev = null;
    for (let slot = 0; slot < 6; slot++) {
      const p = P.queueSlot(till, slot);
      if (prev) assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y) >= 0.6);
      prev = p;
      for (const r of SOLIDS)
        assert.ok(!(p.x > r[0] - 0.29 && p.x < r[0] + r[2] + 0.29 &&
                    p.y > r[1] - 0.29 && p.y < r[1] + r[3] + 0.29),
          `till ${till} slot ${slot} inside solid ${r}`);
    }
  }
});

test('crowd entering through the door does not merge into a blob', () => {
  const agents = Array.from({ length: 14 }, (_, i) => {
    const sp = P.spawnPoint(i);
    const d = DEPT[i % 6];
    return agent(i, sp.x, sp.y, d[0] + 0.4 + (i % 4) * 0.52, d[1] + 1.25);
  });
  const worst = run(agents, 14);
  assert.equal(worst.overlaps, 0, `overlaps during entry: ${worst.overlaps}`);
  assert.ok(worst.minDist >= 0.5, `min distance ${worst.minDist}`);
});

test('queue forms with spacing at the tills', () => {
  // Realistic flow (as in the app): shoppers arrive staggered through
  // the door and join the shortest queue; slots are never double-booked.
  const agents = [];
  const counts = [0, 0, 0];
  let worst = { overlaps: 0, minDist: Infinity };
  for (let step = 0; step < 55 * 60; step++) {
    if (step % 120 === 0 && agents.length < 12) {
      const till = counts.indexOf(Math.min(...counts));
      const slot = counts[till]++;
      const p = P.queueSlot(till, slot);
      const sp = P.spawnPoint(agents.length);
      agents.push(agent(agents.length, sp.x, sp.y, p.x, p.y));
    }
    const m = P.step(agents, SOLIDS, 1 / 60);
    if (step > 30) {
      worst.overlaps = Math.max(worst.overlaps, m.overlaps);
      if (agents.length > 1) worst.minDist = Math.min(worst.minDist, m.minDist);
    }
  }
  assert.equal(worst.overlaps, 0);
  assert.ok(worst.minDist >= 0.5, `min distance ${worst.minDist}`);
  agents.forEach((a, i) => {
    // Overflow slot (4th in a column, behind the drinks fixture gap)
    // settles within half a tile of its slot in a full queue.
    const tol = i >= 9 ? 0.6 : 0.25;
    assert.ok(Math.hypot(a.tx - a.x, a.ty - a.y) < tol,
      `agent ${a.id} reached its slot (d=${Math.hypot(a.tx - a.x, a.ty - a.y).toFixed(2)})`);
  });
});

test('agents slide along fixtures instead of sticking or entering them', () => {
  // Target directly behind the drinks fridge: path crosses the fixture.
  const a = agent(0, 7.7, 4.4, 7.7, 2.4);
  let inside = 0;
  run([a], 12, () => {
    for (const r of SOLIDS)
      if (a.x > r[0] && a.x < r[0] + r[2] && a.y > r[1] && a.y < r[1] + r[3]) inside++;
  });
  assert.equal(inside, 0, 'agent centre never inside a fixture');
  assert.ok(Math.hypot(a.tx - a.x, a.ty - a.y) < 0.35, 'agent got around the fixture');
});

test('head-on corridor traffic resolves without deadlock', () => {
  const agents = [];
  for (let i = 0; i < 6; i++) {
    agents.push(agent(i, 0.7 + i * 0.68, 2.0, 9.3 - i * 0.68, 2.0));
    agents.push(agent(10 + i, 9.3 - i * 0.68, 2.32, 0.7 + i * 0.68, 2.32));
  }
  const worst = run(agents, 25);
  assert.equal(worst.overlaps, 0);
  const arrived = agents.filter(a => Math.hypot(a.tx - a.x, a.ty - a.y) < 0.4).length;
  assert.ok(arrived >= 10, `arrived ${arrived}/12`);
});

test('full-store soak: 20 agents, 3 simulated minutes, zero overlaps', () => {
  // Deterministic pseudo-random target churn like the live store loop.
  let s = 1234567;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const agents = Array.from({ length: 20 }, (_, i) => {
    const sp = P.spawnPoint(i);
    return agent(i, sp.x, sp.y, 5, 4.4, { speed: 0.55 + rnd() * 0.5,
      radius: i % 3 ? 0.29 : 0.34 });
  });
  agents[0] = agent(0, 6.37, 6.62, 6.37, 6.62, { staff: true, role: 'cashier' });
  agents[1] = agent(1, 7.37, 6.62, 7.37, 6.62, { staff: true, role: 'cashier' });
  let worstOverlaps = 0, minDist = Infinity, insideFixture = 0;
  for (let step = 0; step < 180 * 60; step++) {
    for (const a of agents) {
      if (a.role === 'cashier') continue;
      if (Math.hypot(a.tx - a.x, a.ty - a.y) < 0.18) {
        if (rnd() < 0.6) {
          const d = DEPT[(a.id + Math.floor(rnd() * 6)) % 6];
          a.tx = d[0] + 0.35 + (a.id % 4) * 0.52;
          a.ty = d[1] + 1.22 + (Math.floor(a.id / 4) % 2) * 0.34;
        } else {
          const p = P.queueSlot(a.id % 3, Math.floor(a.id / 3) % 4);
          a.tx = p.x; a.ty = p.y;
        }
      }
    }
    const m = P.step(agents, SOLIDS, 1 / 60);
    if (step > 120) {
      worstOverlaps = Math.max(worstOverlaps, m.overlaps);
      minDist = Math.min(minDist, m.minDist);
      for (const a of agents) for (const r of SOLIDS)
        if (a.role !== 'cashier' && a.x > r[0] && a.x < r[0] + r[2] &&
            a.y > r[1] && a.y < r[1] + r[3]) insideFixture++;
    }
  }
  assert.equal(worstOverlaps, 0, `worst overlaps ${worstOverlaps}`);
  assert.ok(minDist >= 0.5, `min distance ${minDist.toFixed(3)}`);
  assert.equal(insideFixture, 0);
});

test('deterministic: identical inputs give identical trajectories', () => {
  const build = () => Array.from({ length: 12 }, (_, i) => {
    const sp = P.spawnPoint(i);
    return agent(i, sp.x, sp.y, 1 + (i % 6) * 1.4, 1.8 + (i % 3));
  });
  const a = build(), b = build();
  run(a, 8); run(b, 8);
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].x, b[i].x);
    assert.equal(a[i].y, b[i].y);
  }
});

test('depth keys: in front draws after fixture, behind draws before', () => {
  const fridge = P.fixtureDepth(7.7, 2.95, 1.15, 0.8); // drinks unit 2
  assert.ok(P.agentDepth({ x: 8.28, y: 4.17 }) > fridge, 'shopper in front');
  assert.ok(P.agentDepth({ x: 8.28, y: 2.5 }) < fridge, 'shopper behind');
  const till = P.fixtureDepth(5.95, 5.6, 0.85, 0.9);
  assert.ok(P.agentDepth({ x: 6.37, y: 5.3 }) < till, 'queue head behind till front face');
});
