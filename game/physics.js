/* Fresh Forecast agent physics (v1.4.1).
 * Deterministic, dependency-free steering + collision core for the live
 * store. Loaded in the browser as window.FFPhysics and in Node tests via
 * module.exports. No Math.random anywhere: identical inputs (seeded agent
 * fields included) always produce identical trajectories.
 *
 * Model: every agent is a circle (radius in tiles) with velocity,
 * acceleration and speed limits. Steering = seek/arrive toward the target
 * plus separation from neighbours; positional constraint passes then
 * guarantee non-overlap between agents and circle-vs-AABB fixture
 * collision with wall sliding (the into-surface velocity component is
 * removed, the tangential component survives). A stuck detector breaks
 * deadlocks with a deterministic perpendicular sidestep. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FFPhysics = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BOUNDS = { minX: 0.25, maxX: 9.75, minY: 0.3, maxY: 6.85 };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* Checkout queue slots: customers approach a till from the north and
   * queue away from it with 0.62-tile spacing, snaking west when the
   * column would reach the drinks fixture. Slot 0 is at the till. */
  function queueSlot(tillIndex, slotIndex) {
    var tillX = 6.37 + tillIndex; // till centres, matches STORE_SOLIDS
    // Straight columns north of each till (x spacing 1.0 between tills,
    // y spacing 0.62). The 4th slot steps around the drinks fixture for
    // the two middle tills, whose columns would hit it.
    var overflowX = [-0.17, -1.17, 0.93, -0.07][tillIndex]; // gap columns x=6.20 / 9.30
    var path = [
      [0, 5.30], [0, 4.68], [0, 4.06], [overflowX, 3.44],
      [overflowX, 2.82], [overflowX, 2.20]
    ];
    var p = path[Math.min(slotIndex, path.length - 1)];
    return { x: tillX + p[0], y: p[1] };
  }

  /* Entrance spawn points spread along the door (east edge, y 4.0-4.9)
   * instead of one shared point, so entering shoppers never stack. */
  function spawnPoint(index) {
    var lane = ((index % 5) + 5) % 5;
    return { x: 9.62 - (lane % 3) * 0.42, y: 3.92 + lane * 0.27 };
  }

  /* Painter's-algorithm depth keys. A fixture sorts by the centre of its
   * front (south) face; a person sorts by their feet. Someone standing
   * in front of a fixture therefore draws after it, someone behind it
   * draws before it and is occluded by the opaque fixture body. */
  function fixtureDepth(x, y, w, d) { return x + w / 2 + y + d; }
  function agentDepth(a) { return a.x + a.y; }

  function isFixed(a) { return a.staff && a.role === 'cashier'; }

  function measure(agents) {
    var overlaps = 0, minDist = Infinity, pairs = 0;
    for (var i = 0; i < agents.length; i++) {
      for (var k = i + 1; k < agents.length; k++) {
        var a = agents[i], b = agents[k];
        var d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < minDist) minDist = d;
        pairs++;
        if (d < (a.radius || 0.29) + (b.radius || 0.29) - 0.02) overlaps++;
      }
    }
    return { overlaps: overlaps, minDist: minDist === Infinity ? 0 : minDist, pairs: pairs };
  }

  /* Circle vs AABB: push the centre out to radius distance and remove
   * the into-surface velocity component so the agent slides along the
   * fixture instead of sticking to it. */
  function collideSolid(a, r) {
    var cx = clamp(a.x, r[0], r[0] + r[2]);
    var cy = clamp(a.y, r[1], r[1] + r[3]);
    var dx = a.x - cx, dy = a.y - cy;
    var d2 = dx * dx + dy * dy, rad = a.radius || 0.29;
    if (d2 > rad * rad) return;
    if (d2 > 1e-9) {
      var d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      a.x = cx + nx * rad; a.y = cy + ny * rad;
      a.hitNx = nx; a.hitNy = ny;
      var vn = a.vx * nx + a.vy * ny;
      if (vn < 0) { a.vx -= vn * nx; a.vy -= vn * ny; }
    } else {
      // Centre inside the box: exit through the nearest face.
      var pushL = a.x - r[0], pushR = r[0] + r[2] - a.x;
      var pushT = a.y - r[1], pushB = r[1] + r[3] - a.y;
      var m = Math.min(pushL, pushR, pushT, pushB);
      if (m === pushL) { a.x = r[0] - rad; a.hitNx = -1; a.hitNy = 0; if (a.vx > 0) a.vx = 0; }
      else if (m === pushR) { a.x = r[0] + r[2] + rad; a.hitNx = 1; a.hitNy = 0; if (a.vx < 0) a.vx = 0; }
      else if (m === pushT) { a.y = r[1] - rad; a.hitNx = 0; a.hitNy = -1; if (a.vy > 0) a.vy = 0; }
      else { a.y = r[1] + r[3] + rad; a.hitNx = 0; a.hitNy = 1; if (a.vy < 0) a.vy = 0; }
    }
  }


  /* --- waypoint navigation -------------------------------------------
   * Straight-line steering jams in queue columns and against fixture
   * faces. When the direct segment crosses a solid, route through a
   * small aisle graph (horizontal aisles, vertical gaps, queue-column
   * entrances, door) with Dijkstra. Deterministic: fixed node order,
   * ties broken by node index. */
  var NAV_NODES = [];
  [0.45, 3.25, 6.25, 9.25].forEach(function (x) {
    NAV_NODES.push([x, 2.12]); NAV_NODES.push([x, 4.32]);
  });
  [6.37, 7.37, 8.37, 9.37].forEach(function (x) { NAV_NODES.push([x, 4.32]); });
  NAV_NODES.push([6.20, 2.12]); NAV_NODES.push([9.30, 2.12]); NAV_NODES.push([9.45, 4.45]); NAV_NODES.push([5.6, 4.32]); NAV_NODES.push([1.6, 4.32]);

  function segmentBlocked(x1, y1, x2, y2, solids, pad, ignoreStart, ignoreEnd) {
    for (var s = 0; s < solids.length; s++) {
      var r = solids[s];
      var minX = r[0] - pad, maxX = r[0] + r[2] + pad;
      var minY = r[1] - pad, maxY = r[1] + r[3] + pad;
      // Starting or ending inside an expanded obstacle (e.g. standing
      // next to a queued shopper) must not block every route out.
      if (ignoreStart && x1 > minX && x1 < maxX && y1 > minY && y1 < maxY) continue;
      if (ignoreEnd && x2 > minX && x2 < maxX && y2 > minY && y2 < maxY) continue;
      var dx = x2 - x1, dy = y2 - y1, t0 = 0, t1 = 1, ok = true;
      var axes = [[x1, dx, minX, maxX], [y1, dy, minY, maxY]];
      for (var i = 0; i < 2; i++) {
        var p = axes[i][0], d = axes[i][1], lo = axes[i][2], hi = axes[i][3];
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } }
        else {
          var ta = (lo - p) / d, tb = (hi - p) / d;
          if (ta > tb) { var tmp = ta; ta = tb; tb = tmp; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 > t1) { ok = false; break; }
        }
      }
      if (ok && t1 > 0.02 && t0 < 0.98) return true;
    }
    return false;
  }

  function planPath(x, y, tx, ty, solids, radius) {
    var pad = (radius || 0.29) + 0.02;
    if (!segmentBlocked(x, y, tx, ty, solids, pad, true, true)) return [];
    var nodes = [[x, y]].concat(NAV_NODES).concat([[tx, ty]]);
    var n = nodes.length, dist = [], prev = [], done = [];
    for (var i = 0; i < n; i++) { dist[i] = Infinity; prev[i] = -1; done[i] = false; }
    dist[0] = 0;
    for (var iter = 0; iter < n; iter++) {
      var u = -1, best = Infinity;
      for (i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0) break;
      done[u] = true;
      if (u === n - 1) break;
      for (var v = 0; v < n; v++) {
        if (done[v] || v === u) continue;
        if (segmentBlocked(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1], solids, pad, u === 0, v === n - 1)) continue;
        var w = Math.hypot(nodes[v][0] - nodes[u][0], nodes[v][1] - nodes[u][1]);
        if (dist[u] + w < dist[v] - 1e-9) { dist[v] = dist[u] + w; prev[v] = u; }
      }
    }
    if (prev[n - 1] < 0 && dist[n - 1] === Infinity) return [];
    var path = [], cur = n - 1;
    while (cur > 0) { path.unshift({ x: nodes[cur][0], y: nodes[cur][1] }); cur = prev[cur]; }
    return path.slice(0, -1); // final target is a.tx/a.ty itself
  }

  function step(agents, solids, dt) {
    var i, k, a, b;
    // --- steering: seek/arrive + separation, accel & speed limits ---
    for (i = 0; i < agents.length; i++) {
      a = agents[i];
      if (a.vx == null) { a.vx = 0; a.vy = 0; }
      if (isFixed(a)) { a.vx = 0; a.vy = 0; continue; }
      if (a._ptx !== a.tx || a._pty !== a.ty) {
        a._ptx = a.tx; a._pty = a.ty;
        a.path = planPath(a.x, a.y, a.tx, a.ty, solids, a.radius);
      }
      while (a.path && a.path.length &&
             Math.hypot(a.path[0].x - a.x, a.path[0].y - a.y) < 0.22) a.path.shift();
      var tx = a.path && a.path.length ? a.path[0].x : a.tx;
      var ty = a.path && a.path.length ? a.path[0].y : a.ty;
      if (a.sidestepT > 0) { tx = a.sidestepX; ty = a.sidestepY; a.sidestepT -= dt; }
      var dx = tx - a.x, dy = ty - a.y;
      var dist = Math.hypot(dx, dy);
      var maxSpeed = a.speed || 0.8;
      var desired = 0;
      if (a.wait <= 0 && dist > 0.04) {
        desired = maxSpeed * clamp(dist / 0.55, 0.18, 1); // arrive slowdown
      }
      var dvx = dist > 1e-6 ? dx / dist * desired : 0;
      var dvy = dist > 1e-6 ? dy / dist * desired : 0;
      // Separation steering: steer away before bodies touch.
      for (k = 0; k < agents.length; k++) {
        if (k === i) continue;
        b = agents[k];
        var sx = a.x - b.x, sy = a.y - b.y;
        var sd = Math.hypot(sx, sy);
        var personal = (a.radius || 0.29) + (b.radius || 0.29) + 0.05;
        if (sd > 1e-6 && sd < personal) {
          var w = (personal - sd) / personal;
          // Yield priority: an agent already at its slot holds position,
          // one still travelling gives way around it.
          var yieldW = dist < 0.2 ? 0.35 : 1.25;
          dvx += sx / sd * w * maxSpeed * 1.15 * yieldW;
          dvy += sy / sd * w * maxSpeed * 1.15 * yieldW;
        } else if (sd <= 1e-6) {
          // Exact stack (should not happen after spawn spread): break
          // symmetry deterministically by id parity.
          dvx += ((a.id || i) % 2 ? 1 : -1) * maxSpeed * 0.6;
        }
      }
      // Wall following: if last step touched a fixture and the target is
      // beyond it, steer tangentially around the obstacle (slide, not stick).
      if ((a.hitNx || a.hitNy) && a.wait <= 0 && dist > 0.3) {
        var into = -(dx / dist * a.hitNx + dy / dist * a.hitNy);
        if (into > 0.25) {
          // Commit to one side until clear of the obstacle: re-choosing
          // every step oscillates head-on against the fixture face.
          if (!a.wallTx && !a.wallTy) {
            var txv = -a.hitNy, tyv = a.hitNx;
            if (txv * dx + tyv * dy < -0.01) { txv = -txv; tyv = -tyv; }
            else if (Math.abs(txv * dx + tyv * dy) <= 0.01) {
              var sgn = (a.id || i) % 2 ? 1 : -1; txv *= sgn; tyv *= sgn;
            }
            a.wallTx = txv; a.wallTy = tyv;
          }
          dvx += a.wallTx * maxSpeed * 0.95;
          dvy += a.wallTy * maxSpeed * 0.95;
        } else { a.wallTx = 0; a.wallTy = 0; }
      } else if (!a.hitNx && !a.hitNy) { a.wallTx = 0; a.wallTy = 0; }
      a.hitNx = 0; a.hitNy = 0;
      var accel = 2.4; // tiles/s^2
      a.vx += clamp(dvx - a.vx, -accel * dt, accel * dt);
      a.vy += clamp(dvy - a.vy, -accel * dt, accel * dt);
      var sp = Math.hypot(a.vx, a.vy), cap = maxSpeed * 1.25;
      if (sp > cap) { a.vx *= cap / sp; a.vy *= cap / sp; }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      // Deadlock detection by displacement (jittering in a crowd still
      // counts as stuck): far from target, barely moved in a second.
      var finalDist = Math.hypot(a.tx - a.x, a.ty - a.y);
      if (a.wait <= 0 && finalDist > 0.35 && !(a.sidestepT > 0)) {
        if (a._anchorX == null) { a._anchorX = a.x; a._anchorY = a.y; a._anchorT = 0; }
        a._anchorT += dt;
        if (Math.hypot(a.x - a._anchorX, a.y - a._anchorY) > 0.12) {
          a._anchorX = a.x; a._anchorY = a.y; a._anchorT = 0;
        } else if (a._anchorT > 1.0) {
          a._anchorX = a.x; a._anchorY = a.y; a._anchorT = 0;
          a.stuckT = 0;
          var sign = ((a.id || i) % 2 ? 1 : -1);
          var px = dist > 1e-6 ? -dy / dist * sign : sign;
          var py = dist > 1e-6 ? dx / dist * sign : 0;
          a.sidestepX = clamp(a.x + px * 0.6, BOUNDS.minX, BOUNDS.maxX);
          a.sidestepY = clamp(a.y + py * 0.6, BOUNDS.minY, BOUNDS.maxY);
          a.sidestepT = 0.7;
          a.deadlockBreaks = (a.deadlockBreaks || 0) + 1;
          // Replan treating settled agents (queues) as obstacles.
          var extra = solids.slice();
          for (var q = 0; q < agents.length; q++) {
            var o = agents[q];
            if (o === a) continue;
            if (Math.hypot(o.tx - o.x, o.ty - o.y) < 0.25 || o.wait > 0)
              extra.push([o.x - 0.3, o.y - 0.3, 0.6, 0.6]);
          }
          a.path = planPath(a.x, a.y, a.tx, a.ty, extra, a.radius);
        }
      } else { a._anchorX = null; a._anchorT = 0; }
    }
    // --- positional constraints, iterated so corrections propagate ---
    for (var pass = 0; pass < 10; pass++) {
      for (i = 0; i < agents.length; i++) {
        a = agents[i];
        if (!isFixed(a)) {
          for (var s0 = 0; s0 < solids.length; s0++) collideSolid(a, solids[s0]);
        }
      }
      for (i = 0; i < agents.length; i++) {
        for (k = i + 1; k < agents.length; k++) {
          a = agents[i]; b = agents[k];
          var ddx = b.x - a.x, ddy = b.y - a.y;
          var dd = Math.hypot(ddx, ddy);
          var minD = (a.radius || 0.29) + (b.radius || 0.29);
          if (dd >= minD) continue;
          if (dd < 1e-6) { ddx = (a.id || i) % 2 ? 1 : -1; ddy = 0.3; dd = Math.hypot(ddx, ddy); }
          var push = (minD - dd) / dd;
          var aFixed = isFixed(a), bFixed = isFixed(b);
          if (aFixed && bFixed) continue;
          var aArr = Math.hypot(a.tx - a.x, a.ty - a.y) < 0.2;
          var bArr = Math.hypot(b.tx - b.x, b.ty - b.y) < 0.2;
          var aShare = aFixed ? 0 : bFixed ? 1 : aArr && !bArr ? 0.15 : bArr && !aArr ? 0.85 : 0.5;
          a.x -= ddx * push * aShare; a.y -= ddy * push * aShare;
          b.x += ddx * push * (1 - aShare); b.y += ddy * push * (1 - aShare);
        }
      }
      for (i = 0; i < agents.length; i++) {
        a = agents[i];
        a.x = clamp(a.x, BOUNDS.minX, BOUNDS.maxX);
        a.y = clamp(a.y, BOUNDS.minY, BOUNDS.maxY);
      }
    }
    return measure(agents);
  }

  return {
    step: step, measure: measure, queueSlot: queueSlot, spawnPoint: spawnPoint,
    fixtureDepth: fixtureDepth, agentDepth: agentDepth, BOUNDS: BOUNDS,
    planPath: planPath, segmentBlocked: segmentBlocked
  };
});
