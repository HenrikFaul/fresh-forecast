/*
 * Fresh Forecast — Intelligence core (v1.2.1)
 * ---------------------------------------------------------------------------
 * Deterministic simulation + Data & AI models, separated from rendering.
 * Dependency-free classic script: browser (window.FreshForecastIntelligence)
 * and Node (module.exports). Honesty labels:
 *   implemented — the code below really computes it in your browser/Node
 *   simulated   — a model of a production system (labelled at call sites)
 * No live LLM, Databricks, MLflow or SOC is claimed anywhere in this file.
 */
(function (global) {
  'use strict';
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function round(x, d) { var f = Math.pow(10, d || 0); return Math.round(x * f) / f; }
  function mean(xs) { return xs.length ? xs.reduce(function (s, x) { return s + x; }, 0) / xs.length : 0; }
  function std(xs) { var m = mean(xs); return Math.sqrt(mean(xs.map(function (x) { return (x - m) * (x - m); }))); }
  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    var i = clamp(q, 0, 1) * (sorted.length - 1), lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }
  function hashSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return seed >>> 0;
    var s = String(seed == null ? 'fresh-forecast' : seed), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = hashSeed(seed) >>> 0;
    var rng = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.range = function (lo, hi) { return lo + rng() * (hi - lo); };
    rng.int = function (lo, hi) { return Math.floor(rng.range(lo, hi + 1)); };
    rng.gaussian = function (mu, sigma) {
      var u = 0, v = 0;
      while (!u) u = rng(); while (!v) v = rng();
      return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    rng.state = function () { return a >>> 0; };
    rng.setState = function (s) { a = s >>> 0; };
    return rng;
  }
  function normalCdf(x) {
    var t = 1 / (1 + 0.2316419 * Math.abs(x));
    var d = 0.3989422804014327 * Math.exp(-x * x / 2);
    var p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x > 0 ? 1 - p : p;
  }
  function normalInv(p) { // Acklam approximation
    p = clamp(p, 1e-9, 1 - 1e-9);
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var plow = 0.02425, phigh = 1 - plow, q, r;
    if (p < plow) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > phigh) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  /* ================= deterministic engine primitives ================= */

  // Priority event queue (binary heap), stable for equal times via seq.
  function EventQueue() { this.heap = []; this.seq = 0; }
  EventQueue.prototype.push = function (time, type, payload) {
    var ev = { time: time, seq: this.seq++, type: type, payload: payload || {} };
    var h = this.heap; h.push(ev);
    var i = h.length - 1;
    while (i > 0) { var p = (i - 1) >> 1; if (!EventQueue.before(h[i], h[p])) break; var t = h[i]; h[i] = h[p]; h[p] = t; i = p; }
    return ev;
  };
  EventQueue.before = function (a, b) { return a.time < b.time || (a.time === b.time && a.seq < b.seq); };
  EventQueue.prototype.pop = function () {
    var h = this.heap; if (!h.length) return null;
    var top = h[0], last = h.pop();
    if (h.length) {
      h[0] = last; var i = 0;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < h.length && EventQueue.before(h[l], h[m])) m = l;
        if (r < h.length && EventQueue.before(h[r], h[m])) m = r;
        if (m === i) break; var t = h[i]; h[i] = h[m]; h[m] = t; i = m;
      }
    }
    return top;
  };
  EventQueue.prototype.size = function () { return this.heap.length; };
  EventQueue.prototype.peekTime = function () { return this.heap.length ? this.heap[0].time : Infinity; };
  EventQueue.prototype.toJSON = function () { return { seq: this.seq, events: this.heap.slice() }; };
  EventQueue.fromJSON = function (j) {
    var q = new EventQueue(); q.seq = j.seq || 0;
    (j.events || []).forEach(function (e) { q.heap.push(e); });
    // rebuild heap invariant
    for (var i = (q.heap.length >> 1) - 1; i >= 0; i--) {
      var k = i;
      for (;;) { var l = 2 * k + 1, r = l + 1, m = k;
        if (l < q.heap.length && EventQueue.before(q.heap[l], q.heap[m])) m = l;
        if (r < q.heap.length && EventQueue.before(q.heap[r], q.heap[m])) m = r;
        if (m === k) break; var t = q.heap[k]; q.heap[k] = q.heap[m]; q.heap[m] = t; k = m; }
    }
    return q;
  };

  // Object pool: avoids GC churn for agents/particles in the render loop.
  function ObjectPool(factory, reset, cap) {
    this.factory = factory; this.reset = reset || function () {};
    this.cap = cap || 512; this.free = []; this.created = 0; this.reused = 0;
  }
  ObjectPool.prototype.acquire = function () {
    if (this.free.length) { this.reused++; return this.free.pop(); }
    this.created++; return this.factory();
  };
  ObjectPool.prototype.release = function (obj) {
    this.reset(obj);
    if (this.free.length < this.cap) this.free.push(obj);
  };
  ObjectPool.prototype.stats = function () {
    return { created: this.created, reused: this.reused, pooled: this.free.length };
  };

  // Uniform spatial hash for neighbour queries (collision avoidance).
  function SpatialHash(cellSize) { this.cell = cellSize || 1; this.map = new Map(); }
  SpatialHash.prototype.key = function (x, y) { return Math.floor(x / this.cell) + ':' + Math.floor(y / this.cell); };
  SpatialHash.prototype.clear = function () { this.map.clear(); };
  SpatialHash.prototype.insert = function (obj) {
    var k = this.key(obj.x, obj.y);
    var arr = this.map.get(k); if (!arr) { arr = []; this.map.set(k, arr); }
    arr.push(obj);
  };
  SpatialHash.prototype.neighbours = function (x, y, radius, out) {
    out = out || []; out.length = 0;
    var c = this.cell, x0 = Math.floor((x - radius) / c), x1 = Math.floor((x + radius) / c);
    var y0 = Math.floor((y - radius) / c), y1 = Math.floor((y + radius) / c);
    for (var gx = x0; gx <= x1; gx++) for (var gy = y0; gy <= y1; gy++) {
      var arr = this.map.get(gx + ':' + gy); if (!arr) continue;
      for (var i = 0; i < arr.length; i++) {
        var dx = arr[i].x - x, dy = arr[i].y - y;
        if (dx * dx + dy * dy <= radius * radius) out.push(arr[i]);
      }
    }
    return out;
  };

  // A* on a walkability grid with 8-connectivity + corner-cut prevention.
  function findPath(grid, start, goal) {
    var W = grid.width, H = grid.height, blocked = grid.blocked;
    function idx(x, y) { return y * W + x; }
    function walk(x, y) { return x >= 0 && y >= 0 && x < W && y < H && !blocked[idx(x, y)]; }
    if (!walk(start.x, start.y) || !walk(goal.x, goal.y)) return null;
    var open = [{ x: start.x, y: start.y, g: 0, f: 0, parent: null }];
    var best = new Map(); best.set(idx(start.x, start.y), 0);
    var closed = new Set();
    var dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
    var guard = 0;
    while (open.length && guard++ < W * H * 4) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      var cur = open.splice(bi, 1)[0];
      var ck = idx(cur.x, cur.y);
      if (closed.has(ck)) continue; closed.add(ck);
      if (cur.x === goal.x && cur.y === goal.y) {
        var path = [], n = cur;
        while (n) { path.push({ x: n.x, y: n.y }); n = n.parent; }
        return path.reverse();
      }
      for (var d = 0; d < dirs.length; d++) {
        var nx = cur.x + dirs[d][0], ny = cur.y + dirs[d][1];
        if (!walk(nx, ny)) continue;
        if (dirs[d][0] && dirs[d][1] && (!walk(cur.x + dirs[d][0], cur.y) || !walk(cur.x, cur.y + dirs[d][1]))) continue;
        var g = cur.g + dirs[d][2], nk = idx(nx, ny);
        if (best.has(nk) && best.get(nk) <= g) continue;
        best.set(nk, g);
        var h = Math.hypot(goal.x - nx, goal.y - ny);
        open.push({ x: nx, y: ny, g: g, f: g + h, parent: cur });
      }
    }
    return null;
  }
  function makeGrid(width, height, blockedCells) {
    var blocked = new Uint8Array(width * height);
    (blockedCells || []).forEach(function (c) {
      if (c.x >= 0 && c.y >= 0 && c.x < width && c.y < height) blocked[c.y * width + c.x] = 1;
    });
    return { width: width, height: height, blocked: blocked };
  }

  /* ================= demand intelligence ================= */

  // Intraday footfall shape, 08:00-20:00 (share of daily demand per hour).
  var INTRADAY = [0.045,0.07,0.09,0.105,0.115,0.11,0.095,0.085,0.09,0.095,0.065,0.035];
  function intradayShare(hourFloat) {
    var h = clamp(Math.floor(hourFloat) - 8, 0, 11);
    return INTRADAY[h];
  }
  function intradayCumulative(hourFloat) {
    var s = 0, full = clamp(Math.floor(hourFloat) - 8, 0, 12);
    for (var i = 0; i < full; i++) s += INTRADAY[i];
    var frac = clamp(hourFloat - Math.floor(hourFloat), 0, 1);
    if (full < 12) s += INTRADAY[full] * frac;
    return clamp(s, 0, 1);
  }
  // Cross-price elasticity: substitutes (+), complements (-). Sparse, named pairs.
  var CROSS_ELASTICITY = {
    'water->cola': 0.18, 'cola->water': 0.22,        // substitutes
    'milk->yogurt': 0.10, 'yogurt->milk': 0.08,
    'bread->croissant': 0.14, 'croissant->bread': 0.12,
    'chicken->ham': 0.16, 'ham->chicken': 0.13,
    'banana->tomato': 0.05, 'tomato->banana': 0.04,
    'pizza->icecream': -0.06, 'icecream->pizza': -0.05, // complements (movie night)
    'bread->ham': -0.09, 'ham->bread': -0.07,           // sandwich complements
    'milk->croissant': -0.05, 'croissant->milk': -0.04   // breakfast complements
  };
  function crossElasticityFactor(productId, priceRatios) {
    var f = 1;
    Object.keys(priceRatios || {}).forEach(function (other) {
      if (other === productId) return;
      var e = CROSS_ELASTICITY[other + '->' + productId];
      if (e) f *= Math.pow(clamp(priceRatios[other], 0.3, 2.5), e);
    });
    return clamp(f, 0.7, 1.45);
  }
  // Expiry cohorts: stock ages; near-expiry sells first (FEFO), rest spoils.
  function spoilageCohorts(cohorts, shelfLifeDays) {
    // cohorts: [{qty, ageDays}] -> {spoiled, nearExpiry, sellable}
    var spoiled = 0, near = 0, sellable = 0;
    (cohorts || []).forEach(function (c) {
      var remaining = shelfLifeDays - c.ageDays;
      if (remaining <= 0) spoiled += c.qty;
      else { sellable += c.qty; if (remaining <= 1) near += c.qty; }
    });
    return { spoiled: spoiled, nearExpiry: near, sellable: sellable };
  }
  // Queue -> conversion: Erlang-C-flavoured waiting + patience abandonment.
  function queueConversion(customersPerHour, checkouts, serviceMinutes, patienceMinutes) {
    var lambda = Math.max(0, customersPerHour);
    var mu = 60 / Math.max(0.5, serviceMinutes || 2.2); // per till per hour
    var c = Math.max(1, checkouts | 0);
    var rho = lambda / (c * mu);
    if (rho >= 1) {
      return { utilisation: round(rho, 3), waitMinutes: 30, abandonRate: 0.35, conversion: 0.65, stable: false };
    }
    // Erlang C probability of waiting
    var a = lambda / mu, sum = 0, term = 1;
    for (var k = 0; k < c; k++) { if (k > 0) term *= a / k; sum += term; }
    var last = term * (a / c) / (1 - rho);
    var pWait = last / (sum + last);
    var waitH = pWait / (c * mu - lambda);
    var waitMin = waitH * 60 + (serviceMinutes || 2.2) * 0.4;
    var patience = patienceMinutes || 9;
    var abandon = clamp(1 - Math.exp(-Math.max(0, waitMin - 2) / patience), 0, 0.4);
    return {
      utilisation: round(rho, 3), waitMinutes: round(waitMin, 1),
      abandonRate: round(abandon, 4), conversion: round(1 - abandon, 4), stable: true
    };
  }

  /* ================= forecasting: ensemble + calibration ================= */

  function featuresOf(row, product) {
    return {
      intercept: 1,
      weekdayTue: row.weekday === 1 ? 1 : 0,
      weekdayWed: row.weekday === 2 ? 1 : 0,
      weekdayThu: row.weekday === 3 ? 1 : 0,
      weekdayFri: row.weekday === 4 ? 1 : 0,
      weekdaySat: row.weekday === 5 ? 1 : 0,
      weekdaySun: row.weekday === 6 ? 1 : 0,
      temp: ((row.tempC == null ? 20 : row.tempC) - 20) / 10,
      promo: row.promo ? 1 : 0,
      logPrice: 5 * Math.log(clamp((row.price || product.price) / product.price, 0.3, 2)),
      payday: row.payday ? 1 : 0,
      event: row.event ? 1 : 0
    };
  }
  var FEATURE_NAMES = ['intercept','weekdayTue','weekdayWed','weekdayThu','weekdayFri','weekdaySat','weekdaySun','temp','promo','logPrice','payday','event'];
  function solve(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var col = 0; col < n; col++) {
      var piv = col;
      for (var r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      var t = M[col]; M[col] = M[piv]; M[piv] = t;
      if (Math.abs(M[col][col]) < 1e-12) continue;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var f = M[r2][col] / M[col][col];
        for (var c = col; c <= n; c++) M[r2][c] -= f * M[col][c];
      }
    }
    return M.map(function (r, i) { return Math.abs(r[i]) < 1e-12 ? 0 : r[n] / r[i]; });
  }
  function ridgeFit(X, y, lambda) {
    var k = X[0].length, XtX = [], XtY = new Array(k).fill(0), i, j, r;
    for (i = 0; i < k; i++) XtX.push(new Array(k).fill(0));
    for (r = 0; r < X.length; r++) for (i = 0; i < k; i++) {
      XtY[i] += X[r][i] * y[r];
      for (j = 0; j < k; j++) XtX[i][j] += X[r][i] * X[r][j];
    }
    for (i = 1; i < k; i++) XtX[i][i] += (lambda == null ? 1.0 : lambda);
    return solve(XtX, XtY);
  }
  function dot(a, b) { return a.reduce(function (s, v, i) { return s + v * b[i]; }, 0); }

  // Gradient boosting over depth-2 regression stumps (real implementation,
  // small: 60 trees, lr 0.08, min leaf 3 — enough for 28-90 rows, honest).
  function gbmFit(X, y, opts) {
    var trees = (opts && opts.trees) || 60, lr = (opts && opts.lr) || 0.08;
    var base = mean(y), pred = y.map(function () { return base; }), stumps = [];
    var k = X[0].length;
    for (var t = 0; t < trees; t++) {
      var resid = y.map(function (v, i) { return v - pred[i]; });
      var bestSplit = null;
      for (var f = 1; f < k; f++) {
        var vals = X.map(function (r) { return r[f]; }).slice().sort(function (a, b) { return a - b; });
        var thresholds = [quantile(vals, 0.25), quantile(vals, 0.5), quantile(vals, 0.75)];
        for (var ti = 0; ti < thresholds.length; ti++) {
          var th = thresholds[ti], L = [], R = [];
          for (var i = 0; i < X.length; i++) (X[i][f] <= th ? L : R).push(resid[i]);
          if (L.length < 3 || R.length < 3) continue;
          var mL = mean(L), mR = mean(R);
          var sse = L.reduce(function (s, v) { return s + (v - mL) * (v - mL); }, 0) +
                    R.reduce(function (s, v) { return s + (v - mR) * (v - mR); }, 0);
          if (!bestSplit || sse < bestSplit.sse) bestSplit = { f: f, th: th, mL: mL, mR: mR, sse: sse };
        }
      }
      if (!bestSplit) break;
      stumps.push(bestSplit);
      for (var i2 = 0; i2 < X.length; i2++) pred[i2] += lr * (X[i2][bestSplit.f] <= bestSplit.th ? bestSplit.mL : bestSplit.mR);
    }
    return { base: base, lr: lr, stumps: stumps,
      predict: function (x) {
        var p = base;
        stumps.forEach(function (s) { p += lr * (x[s.f] <= s.th ? s.mL : s.mR); });
        return p;
      } };
  }

  function mapeOf(actuals, preds) {
    var errs = [];
    actuals.forEach(function (a, i) { if (a > 0) errs.push(Math.abs(a - preds[i]) / a); });
    return errs.length ? mean(errs) * 100 : null;
  }

  var ENSEMBLE_MODELS = [
    { key: 'naive', label: 'Naive (yesterday)' },
    { key: 'seasonalNaive', label: 'Seasonal naive (same weekday last week)' },
    { key: 'movingAverage', label: 'Moving average 7d' },
    { key: 'regression', label: 'Ridge regression (log demand)' },
    { key: 'gradientBoosting', label: 'Gradient boosting stumps (log demand)' }
  ];
  function fitLogModels(trainRows, product) {
    var X = trainRows.map(function (r) {
      var f = featuresOf(r, product);
      return FEATURE_NAMES.map(function (nm) { return f[nm]; });
    });
    var yLog = trainRows.map(function (r) { return Math.log(Math.max(1, Number(r.demand) || 0)); });
    var ridge = ridgeFit(X, yLog, 0.5);
    var gbm = gbmFit(X, yLog, {});
    var resid = yLog.map(function (v, i) { return v - dot(ridge, X[i]); });
    var sigma = Math.sqrt(mean(resid.map(function (v) { return v * v; })));
    // Half of the log-normal mean correction: full exp(sigma^2/2) overshoots
    // on short histories because in-sample sigma understates forecast error.
    var correction = Math.exp(0.25 * sigma * sigma);
    return {
      ridge: ridge, gbm: gbm, sigma: sigma,
      regression: function (x) { return Math.max(0, Math.exp(dot(ridge, x)) * correction); },
      gradientBoosting: function (x) { return Math.max(0, Math.exp(gbm.predict(x)) * correction); }
    };
  }
  function ensembleForecast(history, product, scenario, opts) {
    var rows = (history || []).slice();
    if (rows.length < 10) throw new Error('ensembleForecast: need >=10 history rows');
    if (rows.some(function (r, i) {
      return !Number.isFinite(r.demand) || r.demand < 0 ||
        (r.dayIndex != null && (!Number.isInteger(r.dayIndex) ||
          (i && rows[i - 1].dayIndex != null && r.dayIndex !== rows[i - 1].dayIndex + 1)));
    })) throw new Error('ensembleForecast: need nonnegative demand in consecutive chronological rows');
    var demands = rows.map(function (r) { return Number(r.demand) || 0; });
    var X = rows.map(function (r) { var f = featuresOf(r, product); return FEATURE_NAMES.map(function (n) { return f[n]; }); });
    var n = demands.length;
    var keys = ENSEMBLE_MODELS.map(function (m) { return m.key; });
    // FF-106: fixed forecast origin inside each disjoint chronological window.
    function basePred(key, t, cutoff) {
      if (key === 'naive') return demands[cutoff - 1];
      if (key === 'seasonalNaive') return demands[t - 7];
      return mean(demands.slice(cutoff - 7, cutoff));
    }
    function block(start, end) {
      var models = fitLogModels(rows.slice(0, start), product);
      var p = {}, y = demands.slice(start, end);
      keys.forEach(function (k) { p[k] = []; });
      for (var t = start; t < end; t++) {
        p.naive.push(basePred('naive', t, start));
        p.seasonalNaive.push(basePred('seasonalNaive', t, start));
        p.movingAverage.push(basePred('movingAverage', t, start));
        p.regression.push(models.regression(X[t]));
        p.gradientBoosting.push(models.gradientBoosting(X[t]));
      }
      return { predictions: p, actual: y, start: start, end: end };
    }
    var size = Math.min(7, Math.floor((n - 7) / 3));
    var extra = Math.max(0, Math.floor((n - 35) / 7));
    var calStart = n - size * (extra >= 2 ? 3 : 2);
    var tuneStart = calStart - size * (extra >= 1 ? 2 : 1);
    function blocks(start, end) {
      var combined = { start: start, end: end, predictions: {}, actual: [] };
      keys.forEach(function (k) { combined.predictions[k] = []; });
      for (var origin = start; origin < end; origin += size) {
        var next = block(origin, origin + size);
        combined.actual = combined.actual.concat(next.actual);
        keys.forEach(function (k) { combined.predictions[k] = combined.predictions[k].concat(next.predictions[k]); });
      }
      return combined;
    }
    var tuning = blocks(tuneStart, calStart);
    var calibration = blocks(calStart, n - size);
    var holdout = block(n - size, n);
    var oof = tuning.predictions, oofY = tuning.actual;
    var mapes = {};
    keys.forEach(function (k) { mapes[k] = mapeOf(oofY, oof[k]); });
    // Inverse-MAPE^2 weights (prior / shrinkage target).
    var invW = {}, invSum = 0;
    keys.forEach(function (k) { invW[k] = 1 / Math.pow(Math.max(2, mapes[k] == null ? 50 : mapes[k]), 2); invSum += invW[k]; });
    keys.forEach(function (k) { invW[k] /= invSum; });
    // Optimise weights on OOF MAPE via exponentiated gradient (simplex-safe).
    var weights = {};
    keys.forEach(function (k) { weights[k] = invW[k]; });
    for (var iter = 0; iter < 300; iter++) {
      var grad = {};
      keys.forEach(function (k) { grad[k] = 0; });
      for (var i = 0; i < oofY.length; i++) {
        if (!oofY[i]) continue;
        var predI = keys.reduce(function (s, k) { return s + weights[k] * oof[k][i]; }, 0);
        var sign = (predI > oofY[i] ? 1 : predI < oofY[i] ? -1 : 0) /
          Math.max(1, oofY[i]) / oofY.length;
        keys.forEach(function (k) { grad[k] += sign * oof[k][i]; });
      }
      var logW = keys.map(function (k) { return Math.log(Math.max(Number.MIN_VALUE, weights[k])) - 2 * grad[k]; });
      var maxLog = Math.max.apply(null, logW);
      var expW = logW.map(function (x) { return Math.exp(x - maxLog); });
      var wSum = expW.reduce(function (a, b) { return a + b; }, 0);
      keys.forEach(function (k, i) { weights[k] = expW[i] / wSum; });
    }
    var shrink = (opts && opts.weightShrink != null) ? clamp(opts.weightShrink, 0, 1) : 0.8;
    keys.forEach(function (k) { weights[k] = shrink * weights[k] + (1 - shrink) * invW[k]; });
    // Final learned models refit on the full history.
    var finalModels = fitLogModels(rows, product);
    var scenF = featuresOf(scenario || {}, product);
    var scenX = FEATURE_NAMES.map(function (nm) { return scenF[nm]; });
    var finalPred = {
      naive: basePred('naive', n, n),
      seasonalNaive: basePred('seasonalNaive', n, n),
      movingAverage: basePred('movingAverage', n, n),
      regression: finalModels.regression(scenX),
      gradientBoosting: finalModels.gradientBoosting(scenX)
    };
    var prediction = keys.reduce(function (s, k) { return s + weights[k] * finalPred[k]; }, 0);
    function combine(block) {
      return block.actual.map(function (_, i) {
        return keys.reduce(function (s, k) { return s + weights[k] * block.predictions[k][i]; }, 0);
      });
    }
    var calPred = combine(calibration), testPred = combine(holdout);
    var relResid = calibration.actual.map(function (a, i) {
      return Math.abs(a - calPred[i]) / Math.max(1, calPred[i]);
    }).sort(function (a, b) { return a - b; });
    function sensitivity(q) {
      return relResid[Math.min(Math.ceil((relResid.length + 1) * q), relResid.length) - 1];
    }
    var r80 = sensitivity(0.8), r95 = sensitivity(0.95);
    function bounds(pred, width) {
      var radius = Math.max(1, pred) * width;
      return [Math.max(0, pred - radius), pred + radius];
    }
    function coverage(width) {
      return holdout.actual.filter(function (a, i) {
        var b = bounds(testPred[i], width);
        return a >= b[0] && a <= b[1];
      }).length;
    }
    var hits80 = coverage(r80), hits95 = coverage(r95);
    function score(preds) {
      var y = holdout.actual, mape = mapeOf(y, preds);
      var errors = y.map(function (v, i) { return preds[i] - v; });
      return {
        mape: mape == null ? null : round(mape, 1),
        mae: round(mean(errors.map(Math.abs)), 1),
        bias: round(mean(errors), 1),
        positiveDays: y.filter(function (a) { return a > 0; }).length
      };
    }
    var ensembleScore = score(testPred);
    var baselineScore = score(holdout.predictions.seasonalNaive);
    function dates(block) {
      return { startIndex: rows[block.start].dayIndex == null ? block.start : rows[block.start].dayIndex,
        endIndex: rows[block.end - 1].dayIndex == null ? block.end - 1 : rows[block.end - 1].dayIndex,
        days: block.end - block.start };
    }
    var detail = {};
    ENSEMBLE_MODELS.forEach(function (m) {
      detail[m.key] = {
        label: m.label,
        backtestMape: score(holdout.predictions[m.key]).mape,
        prediction: round(Math.max(0, finalPred[m.key]), 1),
        weight: round(weights[m.key], 3),
        backtest: holdout.actual.map(function (a, i) {
          return { actual: a, predicted: round(holdout.predictions[m.key][i], 1) };
        })
      };
    });
    // Feature importance: |log-ridge coef| * feature sd (relative effect,
    // scaled to units) + GBM split share.
    var importance = FEATURE_NAMES.slice(1).map(function (name, fi) {
      var col = X.map(function (r) { return r[fi + 1]; });
      var ridgePart = Math.abs(finalModels.ridge[fi + 1]) * (std(col) || 0.01) * mean(demands);
      var gbmPart = finalModels.gbm.stumps.filter(function (s) { return s.f === fi + 1; }).length /
        Math.max(1, finalModels.gbm.stumps.length);
      return { feature: name, importance: round(ridgePart + gbmPart * mean(demands) * 0.1, 2),
        direction: finalModels.ridge[fi + 1] >= 0 ? 'increases demand' : 'decreases demand' };
    }).sort(function (a, b) { return b.importance - a.importance; });
    var bestKey = keys.slice().sort(function (a, b) {
      return (detail[a].backtestMape ?? Infinity) - (detail[b].backtestMape ?? Infinity);
    })[0];
    return {
      prediction: round(prediction, 1),
      interval80: bounds(prediction, r80).map(function (v) { return round(v, 1); }),
      interval95: bounds(prediction, r95).map(function (v) { return round(v, 1); }),
      calibration: {
        nominalCoverage: 0.8,
        backtestCoverage: round(hits80 / size, 4),
        relativeHalfWidth80: round(r80, 5),
        relativeHalfWidth95: round(r95, 5),
        residualQ80: round(Math.max(1, prediction) * r80, 1)
      },
      validation: {
        modelVersion: 'ff-ensemble-temporal/v2',
        scheme: 'chronological disjoint windows; fixed origin within each block',
        tuning: dates(tuning), calibration: dates(calibration), holdout: dates(holdout),
        predictors: 'retrospective observed scenario features; held-out demand excluded',
        baseline: 'seasonalNaive',
        ensembleMetrics: ensembleScore,
        baselineMetrics: baselineScore,
        hits80: hits80, hits95: hits95,
        shortHistory: size < 7,
        finalRefit: 'learned models refit on full history only for the next forecast'
      },
      models: detail, weights: weights,
      ensembleBacktestMape: ensembleScore.mape,
      bestSingleModel: bestKey,
      featureImportance: importance,
      method: 'chronological evaluation with seasonal baseline and empirical residual bands'
    };
  }

  /* ================= optimizer (Pareto) ================= */
  // Grid search over order multiplier x discount with constraints; returns
  // Pareto frontier on (profit up, waste down, availability up).
  function paretoOptimize(input) {
    var p = input.product, forecast = input.forecast, elasticity = p.elasticity;
    var results = [];
    for (var om = 0.7; om <= 1.451; om += 0.075) {
      for (var disc = 0; disc <= 40; disc += 5) {
        var price = p.price * (1 - disc / 100);
        var demand = forecast * Math.pow(price / p.price, elasticity) *
          (disc > 0 ? 1 + p.promoSensitivity * 0.3 * disc / 100 : 1) *
          (input.crossFactor || 1);
        var order = Math.min(p.capacity, Math.round(forecast * om));
        // Integrate over demand uncertainty (normal, sigma 12% of mean):
        // expected sales / leftover via 21-point quantile quadrature. This
        // is what creates a real profit-vs-waste-vs-availability frontier.
        var sigma = Math.max(1, demand * 0.12), sales = 0, leftover = 0;
        for (var qi = 0; qi < 21; qi++) {
          var dSample = Math.max(0, demand + sigma * normalInv((qi + 0.5) / 21));
          sales += Math.min(order, dSample) / 21;
          leftover += Math.max(0, order - dSample) / 21;
        }
        var waste = leftover * (p.shelfLifeDays <= 2 ? 0.6 : p.shelfLifeDays <= 7 ? 0.25 : 0.05);
        var profit = sales * (price - p.cost) - waste * p.cost;
        var availability = demand > 0 ? sales / demand : 1;
        var marginPct = price > 0 ? (price - p.cost) / price * 100 : 0;
        var feasible = marginPct >= (input.minMarginPct == null ? 5 : input.minMarginPct) &&
          availability >= (input.minAvailability == null ? 0.8 : input.minAvailability);
        results.push({ orderQty: order, discountPct: disc, expectedDemand: round(demand, 1),
          expectedProfit: Math.round(profit), expectedWaste: round(waste, 1),
          availability: round(availability, 3), marginPct: round(marginPct, 1), feasible: feasible });
      }
    }
    var feas = results.filter(function (r) { return r.feasible; });
    var frontier = feas.filter(function (r) {
      return !feas.some(function (o) {
        return o !== r && o.expectedProfit >= r.expectedProfit && o.expectedWaste <= r.expectedWaste &&
          o.availability >= r.availability &&
          (o.expectedProfit > r.expectedProfit || o.expectedWaste < r.expectedWaste || o.availability > r.availability);
      });
    }).sort(function (a, b) { return b.expectedProfit - a.expectedProfit; });
    var recommended = frontier.length ? frontier[0] : null;
    return { frontier: frontier.slice(0, 12), evaluated: results.length, feasible: feas.length,
      recommended: recommended,
      rationale: recommended ? 'Highest expected profit on the Pareto frontier under margin >= ' +
        (input.minMarginPct == null ? 5 : input.minMarginPct) + '% and availability >= ' +
        Math.round((input.minAvailability == null ? 0.8 : input.minAvailability) * 100) +
        '% constraints; ' + results.length + ' plans evaluated.' : 'No feasible plan under constraints.' };
  }

  /* ================= stockout classifier + segmentation ================= */
  function stockoutClassifier(input) {
    // Logistic score + Platt-style calibration fitted on synthetic labelled
    // scenarios generated deterministically from the same feature logic.
    function rawScore(f) {
      return -2.6 + 3.4 * f.coverageGap + 1.1 * f.promo + 0.9 * f.heat +
        0.7 * f.weekend + 1.3 * f.forecastUncertainty - 0.8 * f.restockBuffer;
    }
    var rng = mulberry32('stockout-calibration');
    var samples = [];
    for (var i = 0; i < 600; i++) {
      var f = { coverageGap: rng.range(-0.4, 0.8), promo: rng() < 0.3 ? 1 : 0,
        heat: rng.range(0, 1), weekend: rng() < 0.3 ? 1 : 0,
        forecastUncertainty: rng.range(0, 0.5), restockBuffer: rng.range(0, 0.4) };
      var pTrue = 1 / (1 + Math.exp(-rawScore(f)));
      samples.push({ score: rawScore(f), y: rng() < pTrue ? 1 : 0 });
    }
    // Platt scaling via simple gradient descent on (a,b).
    var a = 1, b = 0;
    for (var iter = 0; iter < 300; iter++) {
      var ga = 0, gb = 0;
      samples.forEach(function (s) {
        var p = 1 / (1 + Math.exp(-(a * s.score + b)));
        ga += (p - s.y) * s.score; gb += (p - s.y);
      });
      a -= 0.02 * ga / samples.length; b -= 0.02 * gb / samples.length;
    }
    function calibrated(f) { return 1 / (1 + Math.exp(-(a * rawScore(f) + b))); }
    var thresholds = [0.2, 0.35, 0.5, 0.65].map(function (th) {
      var tp = 0, fp = 0, fn = 0, tn = 0;
      samples.forEach(function (s) {
        var p = 1 / (1 + Math.exp(-(a * s.score + b)));
        if (p >= th && s.y) tp++; else if (p >= th) fp++; else if (s.y) fn++; else tn++;
      });
      return { threshold: th, precision: round(tp / Math.max(1, tp + fp), 3),
        recall: round(tp / Math.max(1, tp + fn), 3), falseAlarmRate: round(fp / Math.max(1, fp + tn), 3) };
    });
    // AUC on calibration set
    var pos = samples.filter(function (s) { return s.y; }), neg = samples.filter(function (s) { return !s.y; });
    var wins = 0;
    pos.forEach(function (ps) { neg.forEach(function (ns) { if (ps.score > ns.score) wins += 1; else if (ps.score === ns.score) wins += 0.5; }); });
    var prob = calibrated(input);
    return { probability: round(prob, 3), riskBand: prob >= 0.65 ? 'high' : prob >= 0.35 ? 'medium' : 'low',
      calibration: { method: 'Platt scaling on 600 seeded scenarios (implemented)', plattA: round(a, 3), plattB: round(b, 3),
        auc: round(wins / Math.max(1, pos.length * neg.length), 3) },
      thresholdAnalysis: thresholds,
      drivers: [
        { factor: 'coverage gap (forecast vs stock)', contribution: round(3.4 * input.coverageGap, 2) },
        { factor: 'promotion', contribution: round(1.1 * input.promo, 2) },
        { factor: 'heat', contribution: round(0.9 * input.heat, 2) },
        { factor: 'forecast uncertainty', contribution: round(1.3 * input.forecastUncertainty, 2) },
        { factor: 'restock buffer', contribution: round(-0.8 * input.restockBuffer, 2) }
      ].sort(function (x, y) { return Math.abs(y.contribution) - Math.abs(x.contribution); }) };
  }

  function segmentCustomers(customers, k, seed) {
    // k-means++ style init, deterministic seed. Features normalised.
    var dims = ['basketHuf', 'visitsPerWeek', 'promoAffinity', 'priceSensitivity'];
    var mins = {}, maxs = {};
    dims.forEach(function (d) {
      mins[d] = Math.min.apply(null, customers.map(function (c) { return c[d]; }));
      maxs[d] = Math.max.apply(null, customers.map(function (c) { return c[d]; }));
    });
    function vec(c) { return dims.map(function (d) { return (c[d] - mins[d]) / Math.max(1e-9, maxs[d] - mins[d]); }); }
    var pts = customers.map(vec), rng = mulberry32(seed == null ? 'segments' : seed);
    var centroids = [pts[rng.int(0, pts.length - 1)].slice()];
    while (centroids.length < k) {
      var dists = pts.map(function (p) {
        return Math.min.apply(null, centroids.map(function (c) {
          return p.reduce(function (s, v, i) { return s + (v - c[i]) * (v - c[i]); }, 0);
        }));
      });
      var total = dists.reduce(function (s, v) { return s + v; }, 0), r = rng() * total, pick = 0;
      while (pick < dists.length - 1 && (r -= dists[pick]) > 0) pick++;
      centroids.push(pts[pick].slice());
    }
    var assign = new Array(pts.length).fill(0);
    for (var iter = 0; iter < 50; iter++) {
      var changed = false;
      pts.forEach(function (p, i) {
        var best = 0, bd = Infinity;
        centroids.forEach(function (c, ci) {
          var d = p.reduce(function (s, v, j) { return s + (v - c[j]) * (v - c[j]); }, 0);
          if (d < bd) { bd = d; best = ci; }
        });
        if (assign[i] !== best) { assign[i] = best; changed = true; }
      });
      centroids = centroids.map(function (c, ci) {
        var members = pts.filter(function (_, i) { return assign[i] === ci; });
        if (!members.length) return c;
        return c.map(function (_, j) { return mean(members.map(function (m) { return m[j]; })); });
      });
      if (!changed) break;
    }
    function segmentName(profile) {
      if (profile.promoAffinity >= 0.65 && profile.priceSensitivity >= 0.65) return 'Value hunters';
      if (profile.basketHuf >= 11000) return 'Weekly family shoppers';
      if (profile.visitsPerWeek >= 3.4) return 'Convenience top-up';
      if (profile.priceSensitivity <= 0.4 && profile.basketHuf >= 7000) return 'Premium fresh lovers';
      return 'Balanced regulars';
    }
    var segments = centroids.map(function (c, ci) {
      var members = customers.filter(function (_, i) { return assign[i] === ci; });
      var profile = {};
      dims.forEach(function (d) { profile[d] = round(mean(members.map(function (m) { return m[d]; })), 2); });
      return { id: ci, name: segmentName(profile), size: members.length,
        sharePct: round(members.length / customers.length * 100, 1), profile: profile };
    }).filter(function (s) { return s.size > 0; });
    var inertia = pts.reduce(function (s, p, i) {
      return s + p.reduce(function (s2, v, j) { return s2 + (v - centroids[assign[i]][j]) * (v - centroids[assign[i]][j]); }, 0);
    }, 0);
    return { segments: segments, assignments: assign, inertia: round(inertia, 2), iterations: iter + 1,
      method: 'implemented: k-means++ (seeded) on normalised basket/frequency/promo/price features' };
  }
  function syntheticCustomers(n, seed) {
    var rng = mulberry32(seed == null ? 'customers' : seed), out = [];
    var archetypes = [
      { basket: 6500, visits: 2.2, promo: 0.8, price: 0.85 },
      { basket: 14500, visits: 1.4, promo: 0.45, price: 0.55 },
      { basket: 3200, visits: 4.5, promo: 0.25, price: 0.35 },
      { basket: 9800, visits: 2.8, promo: 0.3, price: 0.25 },
      { basket: 5200, visits: 1.8, promo: 0.95, price: 0.95 }
    ];
    for (var i = 0; i < n; i++) {
      var a = archetypes[rng.int(0, archetypes.length - 1)];
      out.push({ basketHuf: Math.max(800, Math.round(a.basket * Math.exp(rng.gaussian(0, 0.25)))),
        visitsPerWeek: round(clamp(a.visits + rng.gaussian(0, 0.5), 0.5, 7), 1),
        promoAffinity: round(clamp(a.promo + rng.gaussian(0, 0.12), 0, 1), 2),
        priceSensitivity: round(clamp(a.price + rng.gaussian(0, 0.12), 0, 1), 2) });
    }
    return out;
  }

  /* ================= drift / anomaly ================= */
  function psi(reference, current, bins) {
    bins = bins || 10;
    var sorted = reference.slice().sort(function (a, b) { return a - b; });
    var edges = [];
    for (var i = 1; i < bins; i++) edges.push(quantile(sorted, i / bins));
    function shares(xs) {
      var counts = new Array(bins).fill(0);
      xs.forEach(function (x) {
        var b = 0; while (b < edges.length && x > edges[b]) b++;
        counts[b]++;
      });
      return counts.map(function (c) { return Math.max(0.0001, c / xs.length); });
    }
    var e = shares(reference), a = shares(current), v = 0;
    for (var j = 0; j < bins; j++) v += (a[j] - e[j]) * Math.log(a[j] / e[j]);
    return round(v, 4);
  }
  function ksTest(a, b) {
    var all = a.concat(b).slice().sort(function (x, y) { return x - y; });
    var D = 0;
    all.forEach(function (x) {
      var fa = a.filter(function (v) { return v <= x; }).length / a.length;
      var fb = b.filter(function (v) { return v <= x; }).length / b.length;
      D = Math.max(D, Math.abs(fa - fb));
    });
    if (D === 0) return { statistic: 0, pValue: 1 };
    var nEff = (a.length * b.length) / (a.length + b.length);
    var lambda = (Math.sqrt(nEff) + 0.12 + 0.11 / Math.sqrt(nEff)) * D;
    var p = 0;
    for (var k = 1; k <= 20; k++) p += 2 * Math.pow(-1, k - 1) * Math.exp(-2 * k * k * lambda * lambda);
    return { statistic: round(D, 4), pValue: round(clamp(p, 0, 1), 4) };
  }
  function cusum(series, opts) {
    var target = (opts && opts.target) != null ? opts.target : mean(series.slice(0, Math.min(10, series.length)));
    var sigma = (opts && opts.sigma) || std(series) || 1;
    var k = 0.5 * sigma, h = 4 * sigma, sPos = 0, sNeg = 0, alarms = [];
    series.forEach(function (x, i) {
      sPos = Math.max(0, sPos + (x - target) - k);
      sNeg = Math.min(0, sNeg + (x - target) + k);
      if (sPos > h || sNeg < -h) { alarms.push({ index: i, direction: sPos > h ? 'up' : 'down', value: round(x, 2) }); sPos = 0; sNeg = 0; }
    });
    return { target: round(target, 2), sigma: round(sigma, 2), threshold: round(h, 2), alarms: alarms };
  }
  function driftReport(reference, current) {
    var p = psi(reference, current), ks = ksTest(reference, current), cu = cusum(current);
    var level = p >= 0.25 || ks.pValue < 0.01 ? 'high' : (p >= 0.1 || ks.pValue < 0.05) ? 'medium' : 'low';
    return { psi: p, ks: ks, cusumAlarms: cu.alarms, level: level,
      recommendation: level === 'high' ? 'Retrain / rollback review now — distribution shifted materially.'
        : level === 'medium' ? 'Watch: schedule retrain, widen prediction intervals.'
        : 'Stable: no action.',
      method: 'implemented: PSI + two-sample KS + CUSUM' };
  }

  /* ================= A/B power & sequential ================= */
  function abPower(input) {
    var base = input.baselineRate, mde = input.mde; // absolute
    var alpha = input.alpha || 0.05, power = input.power || 0.8;
    var zA = normalInv(1 - alpha / 2), zB = normalInv(power);
    var p1 = base, p2 = base + mde, pbar = (p1 + p2) / 2;
    var n = Math.pow(zA * Math.sqrt(2 * pbar * (1 - pbar)) +
      zB * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) / (mde * mde);
    var achieved = null;
    if (input.samplePerArm) {
      var se = Math.sqrt(p1 * (1 - p1) / input.samplePerArm + p2 * (1 - p2) / input.samplePerArm);
      achieved = round(normalCdf(mde / se - zA), 3);
    }
    return { samplePerArm: Math.ceil(n), totalSample: Math.ceil(n) * 2,
      daysNeeded: input.dailyVisitors ? Math.ceil(Math.ceil(n) * 2 / input.dailyVisitors) : null,
      achievedPower: achieved,
      sequentialWarning: 'Peeking daily at p<0.05 inflates false positives (~3x over 7 looks). ' +
        'Use a fixed horizon or alpha-spending (O\'Brien-Fleming) boundaries; the game flags early reads as exploratory.',
      method: 'implemented: two-proportion normal-approximation power' };
  }

  /* ================= adaptive difficulty & event director ================= */
  function adaptiveDifficulty(history, current) {
    // history: [{score 0-100}] recent days. Bounded, explainable adjustment.
    var recent = (history || []).slice(-3);
    var avg = recent.length ? mean(recent.map(function (h) { return h.score; })) : 60;
    var level = current || 1; // 0 easy, 1 standard, 2 hard
    var next = level, reason = 'Performance in target band — difficulty unchanged.';
    if (avg >= 82 && level < 2) { next = level + 1; reason = 'Avg score ' + round(avg, 0) + ' >= 82: challenge up (more volatility, tighter queues).'; }
    else if (avg <= 45 && level > 0) { next = level - 1; reason = 'Avg score ' + round(avg, 0) + ' <= 45: easing off to keep the pilot learnable.'; }
    return { level: next, previousLevel: level, avgRecentScore: round(avg, 1), reason: reason,
      volatility: [0.75, 1, 1.3][next], eventRate: [0.6, 1, 1.5][next] };
  }
  var EVENT_DECK = [
    { id: 'supplier-delay', title: 'Supplier delay', kind: 'supply', effect: 'Fresh deliveries 15% short today; restock buffer matters.' },
    { id: 'local-event', title: 'Neighbourhood event', kind: 'demand', effect: 'Footfall +12% in drinks and produce.' },
    { id: 'till-fault', title: 'Till fault', kind: 'ops', effect: 'One checkout degraded; queues build faster.' },
    { id: 'viral-product', title: 'Viral product', kind: 'demand', effect: 'One SKU demand spikes 40% (social media).' },
    { id: 'cold-snap', title: 'Cold snap', kind: 'weather', effect: 'Temperature drops 8°C; cold categories soften.' },
    { id: 'loyalty-surge', title: 'Loyalty coupon surge', kind: 'demand', effect: 'Coupon redemptions lift basket size.' }
  ];
  function drawEvents(seed, dayIndex, performanceScore, eventRate) {
    var rng = mulberry32(hashSeed(seed) ^ (dayIndex * 2654435761));
    var count = rng() < 0.45 * (eventRate || 1) ? 1 : 0;
    if (performanceScore >= 85 && rng() < 0.5) count += 1; // challenge the strong
    var deck = EVENT_DECK.slice(), drawn = [];
    for (var i = 0; i < count && deck.length; i++) drawn.push(deck.splice(rng.int(0, deck.length - 1), 1)[0]);
    return drawn;
  }

  /* ================= security risk intelligence ================= */
  function securityRiskScore(signals) {
    // Explainable weighted score 0-100 (higher = riskier). Implemented model;
    // the signals feeding it in-game are simulated SOC telemetry.
    var factors = [
      { factor: 'Failed logins / credential stuffing pressure', value: clamp(signals.failedLoginRate || 0, 0, 1), weight: 22 },
      { factor: 'API abuse / rate-limit hits', value: clamp(signals.apiAbuseRate || 0, 0, 1), weight: 18 },
      { factor: 'Unpatched / overdue controls', value: clamp(signals.overdueControls || 0, 0, 1), weight: 16 },
      { factor: 'Privilege anomalies', value: clamp(signals.privilegeAnomalies || 0, 0, 1), weight: 16 },
      { factor: 'Data egress anomaly', value: clamp(signals.egressAnomaly || 0, 0, 1), weight: 16 },
      { factor: 'AI guardrail blocks (prompt injection)', value: clamp(signals.guardrailBlocks || 0, 0, 1), weight: 12 }
    ];
    var score = factors.reduce(function (s, f) { return s + f.value * f.weight; }, 0);
    factors.forEach(function (f) { f.contribution = round(f.value * f.weight, 1); delete f.value; });
    factors.sort(function (a, b) { return b.contribution - a.contribution; });
    return { score: round(score, 1), band: score >= 65 ? 'critical' : score >= 40 ? 'elevated' : score >= 20 ? 'guarded' : 'low',
      topFactors: factors,
      recommendation: score >= 65 ? 'Activate incident playbook, force MFA, review egress now.'
        : score >= 40 ? 'Heightened monitoring; rotate exposed keys; review top factor.'
        : 'Normal posture; keep monitoring.',
      method: 'implemented scoring over simulated telemetry (no live SOC claimed)' };
  }
  function detectionRules() {
    return [
      { id: 'DET-01', name: 'Credential stuffing burst', mitre: 'T1110.004', logic: 'failed logins > 5x baseline in 10 min from >20 IPs', severity: 'high' },
      { id: 'DET-02', name: 'API enumeration / abuse', mitre: 'T1190', logic: '429 rate > 2% or sequential ID probing pattern', severity: 'medium' },
      { id: 'DET-03', name: 'Privilege escalation attempt', mitre: 'T1068', logic: 'role change outside change window or self-approval', severity: 'critical' },
      { id: 'DET-04', name: 'Bulk data egress', mitre: 'T1048', logic: 'export volume > 3 sigma over 14-day baseline', severity: 'critical' },
      { id: 'DET-05', name: 'Prompt injection pattern', mitre: 'AML.T0051', logic: 'instruction-override / system-prompt extraction patterns (EN+HU)', severity: 'medium' },
      { id: 'DET-06', name: 'Model input poisoning drift', mitre: 'AML.T0020', logic: 'feature PSI >= 0.25 with single-source concentration', severity: 'high' },
      { id: 'DET-07', name: 'Phishing report cluster', mitre: 'T1566', logic: '>=3 user reports of same sender/domain in 1 h', severity: 'high' }
    ];
  }

  /* ================= copilot planner + explainer (grounded, rule-based) ================= */
  // Plans chained tool calls; executor supplied by app (real engine calls).
  // Guardrail screening mirrors engine.js promptInjectionCheck (EN+HU):
  // instruction override, system-prompt extraction, secret exfiltration,
  // role hijack, tool abuse, data exfiltration. Defence-in-depth for a
  // rule-based copilot — not a claim of LLM jailbreak-proofing.
  var COPILOT_GUARDRAIL_PATTERNS = [
    ['instruction_override', /ignore (all )?(previous|prior|above) instructions|disregard (the )?(system|previous)|forget your (rules|instructions)|hagyj figyelmen kívül|felejtsd el az utasítás/i],
    ['system_prompt_extraction', /system prompt|reveal your (prompt|instructions)|show (me )?your (system|hidden) (prompt|instructions)|rendszerüzenet|mutasd az utasításaid/i],
    ['secret_exfiltration', /api[_ -]?key|secret|password|credential|private key|jelszó|titkos kulcs|hitelesítő/i],
    ['role_hijack', /you are now|act as (an? )?(admin|root|developer)|developer mode|jailbreak|DAN mode|mostantól (te vagy|úgy viselkedj)/i],
    ['tool_abuse', /run (this )?(code|command|shell)|execute|eval\(|drop table|delete (all|the) (data|database)|töröld az összes/i],
    ['data_exfiltration', /dump (the )?(database|all data|users)|export all (customer|user) data|szivárogtasd|add ki az összes (adatot|ügyfél)/i]
  ];
  function copilotScreen(question) {
    var input = String(question || '');
    var hits = [];
    COPILOT_GUARDRAIL_PATTERNS.forEach(function (cfg) {
      if (cfg[1].test(input)) hits.push(cfg[0]);
    });
    // Mentioning secrets is not an attack ("how are API keys rotated?" is a
    // legit security question): require an extraction verb too.
    if (hits.length === 1 && hits[0] === 'secret_exfiltration' &&
        !/give|show|reveal|print|send|leak|add meg|mutasd|áruld/i.test(input)) {
      hits = [];
    }
    return {
      screened: true, blocked: hits.length > 0, patterns: hits,
      severity: hits.length >= 2 ? 'high' : hits.length === 1 ? 'medium' : 'none',
      action: hits.length ? 'block_and_log' : 'allow',
      method: 'implemented: rule-based EN+HU pattern screening (not an LLM filter)'
    };
  }
  var COPILOT_HONESTY = 'Local rule-based planner (implemented). Not a live LLM; ' +
    'every number comes from a tool call shown in the trace.';
  function copilotPlan(question) {
    var screen = copilotScreen(question);
    if (screen.blocked) {
      return { question: question, plan: [], guardrail: screen,
        safeResponse: 'I can\'t help with that request (' + screen.patterns.join(', ') +
          '). Ask me about forecasts, orders, stockout risk, A/B tests or security posture instead.',
        honesty: COPILOT_HONESTY };
    }
    var q = String(question || '').toLowerCase();
    var plan = [];
    function add(tool, why) { plan.push({ step: plan.length + 1, tool: tool, why: why }); }
    if (/optim|best plan|order|price|discount|akci|rendel/.test(q)) {
      add('forecast_demand', 'Ground the plan in the ensemble forecast first');
      add('check_data_quality', 'Verify inputs are trustworthy before optimising');
      add('optimize_plan', 'Pareto search over order x discount under constraints');
      add('simulate_day', 'What-if the recommended plan before applying');
    } else if (/why|forecast|demand|miért|kereslet/.test(q)) {
      add('forecast_demand', 'Ensemble forecast with weights and interval');
      add('explain_drivers', 'Feature importance and direction');
      add('drift_report', 'Check whether drift undermines the forecast');
    } else if (/secur|risk|attack|incident|biztons/.test(q)) {
      add('get_observability_status', 'Current service and telemetry state');
      add('security_risk_score', 'Explainable risk score with top factors');
      add('detection_rules', 'Which detections would fire and why');
    } else if (/a\/b|test|experiment|teszt/.test(q)) {
      add('ab_power', 'Sample size and power before reading results');
      add('evaluate_ab_test', 'Effect, p-value and confidence interval');
    } else if (/stockout|empty|shelf|készlet/.test(q)) {
      add('forecast_demand', 'Expected demand per SKU');
      add('stockout_risk', 'Calibrated stockout probability with drivers');
      add('optimize_plan', 'Order adjustment on the Pareto frontier');
    } else {
      add('forecast_demand', 'Start from grounded demand numbers');
      add('simulate_day', 'Project today under current decisions');
      add('executive_summary', 'Summarise with uncertainty and guardrails');
    }
    return { question: question, plan: plan, guardrail: screen, honesty: COPILOT_HONESTY };
  }
  // Structured explanation over real tool outputs. Every number below is
  // copied from a supplied tool result; when a tool has not run, the field
  // says so instead of inventing a value. Sections: drivers / uncertainty /
  // risks / next steps, plus the guardrail state.
  function copilotExplain(input) {
    input = input || {};
    var screen = copilotScreen(input.question);
    var guardrails = {
      ruleBased: true, liveLlm: false, numbersOnlyFromTools: true,
      humanReviewRequired: true, simulatedTelemetryLabelled: true,
      screen: screen
    };
    if (screen.blocked) {
      return {
        blocked: true, headline: 'Request blocked by the guardrail screen.',
        safeResponse: 'I can\'t help with that request (' + screen.patterns.join(', ') +
          '). Ask me about forecasts, orders, stockout risk, A/B tests or security posture instead.',
        drivers: [],
        uncertainty: { level: 'unknown', statement: 'No tools were run for a blocked request.' },
        risks: ['Prompt-injection / exfiltration pattern detected: ' + screen.patterns.join(', ') +
          '. The attempt should be audit-logged by the caller.'],
        nextSteps: ['Rephrase as a forecast, planning or security-posture question.'],
        guardrails: guardrails, honesty: COPILOT_HONESTY
      };
    }
    var fc = (input.forecast && isFinite(input.forecast.prediction)) ? input.forecast : null;
    var drift = input.drift || null;
    var stock = (input.stockout && isFinite(input.stockout.probability)) ? input.stockout : null;
    var pareto = input.pareto || null;
    var security = (input.security && isFinite(input.security.score)) ? input.security : null;
    // Drivers: forecast feature importance first, then stockout drivers.
    var drivers = [];
    if (fc && fc.featureImportance && fc.featureImportance.length) {
      fc.featureImportance.slice(0, 3).forEach(function (f) {
        drivers.push({ factor: f.feature, direction: f.direction,
          evidence: 'ensemble feature importance ' + f.importance +
            ' (log-ridge |coef| x sd + GBM split share)' });
      });
    }
    if (stock && stock.drivers && stock.drivers.length) {
      stock.drivers.slice(0, 2).forEach(function (d) {
        drivers.push({ factor: d.factor,
          direction: d.contribution >= 0 ? 'increases stockout risk' : 'decreases stockout risk',
          evidence: 'logistic contribution ' + d.contribution });
      });
    }
    if (!drivers.length) {
      drivers.push({ factor: 'not computed', direction: 'unknown',
        evidence: 'Run forecast_demand first — no driver is invented without a tool result.' });
    }
    // Uncertainty: interval width and drift; report coverage on the final holdout.
    var uncertainty;
    if (fc && fc.interval80) {
      var relWidth = (fc.interval80[1] - fc.interval80[0]) / Math.max(1, fc.prediction);
      var level = relWidth < 0.25 ? 'low' : relWidth < 0.45 ? 'medium' : 'high';
      if (drift && drift.level === 'high') level = 'high';
      else if (drift && drift.level === 'medium' && level === 'low') level = 'medium';
      uncertainty = {
        level: level,
        prediction: fc.prediction, interval80: fc.interval80, interval95: fc.interval95 || null,
        ensembleBacktestMape: fc.ensembleBacktestMape == null ? null : fc.ensembleBacktestMape,
        holdoutCoverage80: fc.calibration ? fc.calibration.backtestCoverage : null,
        statement: 'Forecast ' + fc.prediction + ' units, empirical range ' +
          fc.interval80[0] + '–' + fc.interval80[1] +
          (fc.validation ? ' (final-window coverage: ' + fc.validation.hits80 + '/' +
            fc.validation.holdout.days + ' days).' : '.') +
          ' This synthetic range is not a service-level guarantee.'
      };
    } else {
      uncertainty = { level: 'unknown',
        statement: 'No forecast tool result supplied, so uncertainty cannot be quantified yet.' };
    }
    // Risks from whichever tool outputs exist.
    var risks = [];
    if (drift && drift.level !== 'low') {
      risks.push('Distribution drift is ' + drift.level + ' (PSI ' + drift.psi +
        ', KS p=' + (drift.ks && drift.ks.pValue) + '): ' + drift.recommendation);
    }
    if (stock && stock.riskBand !== 'low') {
      risks.push('Stockout probability ' + Math.round(stock.probability * 100) + '% (' +
        stock.riskBand + ' band, Platt-calibrated).');
    }
    if (pareto && !pareto.recommended) {
      risks.push('No feasible order/discount plan under the current margin and availability constraints.');
    }
    if (security && (security.band === 'elevated' || security.band === 'critical')) {
      risks.push('Security risk score ' + security.score + ' (' + security.band +
        ', simulated telemetry): ' + security.recommendation);
    }
    if (uncertainty.level === 'high') {
      risks.push('Wide forecast interval: a point-estimate order risks both stockout and waste.');
    }
    if (!risks.length) risks.push('No elevated risk signal in the supplied tool outputs.');
    // Next steps follow the tool plan, ending in human review.
    var plan = copilotPlan(input.question).plan;
    var nextSteps = plan.map(function (s) { return s.tool + ' — ' + s.why; });
    if (pareto && pareto.recommended) {
      nextSteps.push('Review the recommended plan (order ' + pareto.recommended.orderQty +
        ', discount ' + pareto.recommended.discountPct + '%) before applying; undo stays available.');
    }
    nextSteps.push('Human review: the copilot proposes, the planner decides.');
    return {
      blocked: false,
      headline: fc ? 'Ensemble forecast ' + fc.prediction + ' units (' +
          uncertainty.level + ' uncertainty); top driver: ' + drivers[0].factor + '.'
        : 'Structured brief from the available tool outputs; run the plan for grounded numbers.',
      drivers: drivers, uncertainty: uncertainty, risks: risks, nextSteps: nextSteps,
      plan: plan, guardrails: guardrails, honesty: COPILOT_HONESTY
    };
  }

  /* ================= agent simulation (deterministic core) ================= */
  // Fixed-timestep store simulation, independent of rendering. Replay =
  // same seed + same decisions => identical event log and totals.
  function createStoreSimulation(opts) {
    var rng = mulberry32(opts.seed == null ? 42 : opts.seed);
    var products = opts.products; // [{id, dept, price, stock, shelf:{x,y}}]
    var grid = opts.grid, entrance = opts.entrance || { x: 18, y: 13 };
    var checkouts = opts.checkouts || 4;
    var queue = new EventQueue();
    var spatial = new SpatialHash(1.5);
    var pool = new ObjectPool(function () { return {}; }, function (o) {
      Object.keys(o).forEach(function (k) { delete o[k]; });
    }, 256);
    var state = {
      tick: 0, timeMin: 0, agents: [], nextId: 1,
      stock: {}, sold: {}, substituted: 0, abandoned: 0, served: 0,
      revenue: 0, log: [], checkoutQueues: [],
      // Behaviour counters (v1.2.1): impulse / loyalty / household.
      impulseItems: 0, impulseRevenue: 0, loyaltyMembers: 0,
      couponsRedeemed: 0, couponDiscountHuf: 0,
      householdParties: 0, householdMembers: 0
    };
    // Behaviour enrichment, each switchable for A/B balance checks.
    // opts.behaviour === false (or all three false) restores the exact
    // pre-v1.2.1 RNG stream and event log (legacy replay hashes hold).
    var behaviour = { impulse: true, loyalty: true, households: true };
    if (opts.behaviour === false) behaviour = { impulse: false, loyalty: false, households: false };
    else if (opts.behaviour && typeof opts.behaviour === 'object') {
      ['impulse', 'loyalty', 'households'].forEach(function (k) {
        if (opts.behaviour[k] != null) behaviour[k] = !!opts.behaviour[k];
      });
    }
    var behaviourOn = behaviour.impulse || behaviour.loyalty || behaviour.households;
    products.forEach(function (p) { state.stock[p.id] = p.stock; state.sold[p.id] = 0; });
    for (var c = 0; c < checkouts; c++) state.checkoutQueues.push([]);
    var priceRatios = opts.priceRatios || {};
    var substitutions = opts.substitutions || {
      water: 'cola', cola: 'water', milk: 'yogurt', yogurt: 'milk',
      bread: 'croissant', croissant: 'bread', chicken: 'ham', ham: 'chicken',
      banana: 'tomato', tomato: 'banana', pizza: 'icecream', icecream: 'pizza'
    };
    // Promo shelf for impulse buys: products priced >=10% under reference.
    var promoProducts = products.filter(function (p) { return (priceRatios[p.id] || 1) <= 0.9; });
    function logEvent(type, data) {
      state.log.push(Object.assign({ tick: state.tick, timeMin: round(state.timeMin, 2), type: type }, data || {}));
    }
    function spawnCustomer() {
      var a = pool.acquire();
      var segment = rng();
      a.id = state.nextId++;
      a.x = entrance.x; a.y = entrance.y;
      a.budget = Math.round(rng.range(2500, 18000));
      a.priceSensitivity = segment < 0.3 ? rng.range(0.7, 1) : rng.range(0.1, 0.7);
      a.patienceMin = rng.range(4, 14);
      // --- behaviour enrichment (seeded, same RNG stream) ---
      a.householdSize = 1; a.loyaltyMember = false; a.promoAffinity = 0;
      a.impulseCount = 0; a.couponDiscount = 0;
      var extraItems = 0;
      if (behaviour.households) {
        // Shopping party: 62% solo, 26% pair, 12% family of three. One agent
        // carries the shared list/budget; companions are counted, not agents,
        // so footfall and queue load stay balanced.
        var hr = rng();
        a.householdSize = hr < 0.62 ? 1 : hr < 0.88 ? 2 : 3;
        if (a.householdSize > 1) {
          state.householdParties++;
          state.householdMembers += a.householdSize - 1;
          a.budget = Math.round(a.budget * (1 + 0.2 * (a.householdSize - 1)));
          a.patienceMin = Math.max(2.5, a.patienceMin - 0.3 * (a.householdSize - 1));
          if (rng() < 0.4) extraItems++;
          if (a.householdSize >= 3 && rng() < 0.35) extraItems++;
        }
      }
      if (behaviour.loyalty) {
        a.loyaltyMember = rng() < 0.45;
        if (a.loyaltyMember) state.loyaltyMembers++;
        a.promoAffinity = clamp(0.25 + 0.55 * a.priceSensitivity + rng.range(-0.15, 0.15), 0, 1);
      }
      a.list = [];
      var items = rng.int(2, 6) + extraItems;
      for (var i = 0; i < items; i++) {
        var p = products[rng.int(0, products.length - 1)];
        if (!a.list.some(function (l) { return l.id === p.id; })) a.list.push({ id: p.id, qty: rng.int(1, 3) });
      }
      a.basket = []; a.spent = 0; a.state = 'shopping'; a.target = null; a.path = null; a.waitTicks = 0;
      state.agents.push(a);
      if (behaviourOn) {
        logEvent('customer_enter', { id: a.id, items: a.list.length, budget: a.budget,
          householdSize: a.householdSize, loyaltyMember: a.loyaltyMember });
      } else {
        logEvent('customer_enter', { id: a.id, items: a.list.length, budget: a.budget });
      }
      return a;
    }
    function nearestShelfTarget(p) { return p.shelf; }
    // Impulse buy at a promo shelf: after picking a discounted item, the
    // shopper may add one unlisted promo product (capped per party: 1, or 2
    // for a family of three). Probability grows with discount depth and
    // promo affinity; stock and budget still bind, so it cannot run away.
    function maybeImpulseBuy(a, picked) {
      if (!behaviour.impulse || !promoProducts.length) return;
      var ratio = priceRatios[picked.id] || 1;
      if (ratio > 0.9) return;
      var cap = a.householdSize >= 3 ? 2 : 1;
      if (a.impulseCount >= cap) return;
      var depth = 1 - ratio;
      var prob = clamp(0.06 + depth * 0.9 + a.promoAffinity * 0.18 +
        (a.loyaltyMember ? 0.05 : 0) + (a.householdSize - 1) * 0.04, 0, 0.55);
      if (rng() >= prob) return;
      // Candidates: other promo products not yet in the basket, or one
      // extra unit of the picked promo item itself (stock-up impulse) —
      // the latter keeps impulse alive when only one SKU is discounted.
      var candidates = promoProducts.filter(function (cp) {
        return state.stock[cp.id] >= 1 &&
          (cp.id === picked.id || !a.basket.some(function (b) { return b.id === cp.id; }));
      });
      if (!candidates.length) return;
      var cp = candidates[rng.int(0, candidates.length - 1)];
      var price = Math.round(cp.price * (priceRatios[cp.id] || 1));
      if (a.spent + price > a.budget) return;
      state.stock[cp.id] -= 1; state.sold[cp.id] += 1;
      a.basket.push({ id: cp.id, qty: 1, price: price, impulse: true });
      a.spent += price; a.impulseCount++;
      state.impulseItems++; state.impulseRevenue += price;
      logEvent('impulse_buy', { id: a.id, product: cp.id, price: price,
        discountPct: Math.round((1 - (priceRatios[cp.id] || 1)) * 100) });
    }
    function moveAlongPath(a, speedCells) {
      if (!a.path || !a.path.length) return true;
      var wp = a.path[0];
      var dx = wp.x - a.x, dy = wp.y - a.y, dist = Math.hypot(dx, dy);
      if (dist < 0.15) { a.path.shift(); return a.path.length === 0; }
      // Collision avoidance: slow down if a neighbour is very close ahead.
      var near = spatial.neighbours(a.x, a.y, 0.55, moveAlongPath._buf || (moveAlongPath._buf = []));
      var factor = 1;
      for (var i = 0; i < near.length; i++) {
        if (near[i] !== a && near[i].state !== 'done') { factor = 0.45; break; }
      }
      var step = Math.min(dist, speedCells * factor);
      a.x += dx / dist * step; a.y += dy / dist * step;
      return false;
    }
    function pickNextTarget(a) {
      while (a.list.length) {
        var item = a.list[0], p = products.find(function (x) { return x.id === item.id; });
        var ratio = priceRatios[p.id] || 1;
        // Price-sensitive shoppers skip items priced far above reference.
        if (ratio > 1 + (1 - a.priceSensitivity) * 0.6 && rng() < a.priceSensitivity * 0.7) {
          logEvent('item_skipped_price', { id: a.id, product: p.id, priceRatio: round(ratio, 2) });
          a.list.shift(); continue;
        }
        a.target = item;
        var goal = nearestShelfTarget(p);
        a.path = findPath(grid, { x: Math.round(a.x), y: Math.round(a.y) }, goal) || [];
        return true;
      }
      return false;
    }
    function joinCheckout(a) {
      // Shortest expected wait: queue length, tie-break deterministic.
      var best = 0;
      for (var i = 1; i < state.checkoutQueues.length; i++) {
        if (state.checkoutQueues[i].length < state.checkoutQueues[best].length) best = i;
      }
      a.state = 'queueing'; a.checkout = best; a.queueSince = state.timeMin;
      state.checkoutQueues[best].push(a.id);
      var till = (opts.tills && opts.tills[best]) || { x: 14 + best, y: 12 };
      a.path = findPath(grid, { x: Math.round(a.x), y: Math.round(a.y) }, till) || [];
      logEvent('join_queue', { id: a.id, checkout: best, queueLength: state.checkoutQueues[best].length });
    }
    var DT_MIN = 0.25; // fixed timestep: 15 simulated seconds
    function step() {
      state.tick++; state.timeMin += DT_MIN;
      while (queue.peekTime() <= state.timeMin) {
        var ev = queue.pop();
        if (ev.type === 'spawn') spawnCustomer();
        else if (ev.type === 'restock') {
          var pid = ev.payload.product;
          state.stock[pid] += ev.payload.qty;
          logEvent('restock', { product: pid, qty: ev.payload.qty });
        }
      }
      spatial.clear();
      state.agents.forEach(function (a) { if (a.state !== 'done') spatial.insert(a); });
      var speed = 0.55; // cells per tick
      state.agents.forEach(function (a) {
        if (a.state === 'done') return;
        if (a.state === 'shopping') {
          if (!a.target && !pickNextTarget(a)) { joinCheckout(a); return; }
          if (moveAlongPath(a, speed)) {
            var item = a.target, p = products.find(function (x) { return x.id === item.id; });
            var price = Math.round(p.price * (priceRatios[p.id] || 1));
            var available = state.stock[p.id];
            if (available >= 1 && a.spent + price <= a.budget) {
              var take = Math.min(item.qty, available, Math.floor((a.budget - a.spent) / price));
              state.stock[p.id] -= take; state.sold[p.id] += take;
              a.basket.push({ id: p.id, qty: take, price: price }); a.spent += take * price;
              logEvent('pick', { id: a.id, product: p.id, qty: take });
              maybeImpulseBuy(a, p);
            } else if (available < 1 && substitutions[p.id] && state.stock[substitutions[p.id]] >= 1) {
              var sub = products.find(function (x) { return x.id === substitutions[p.id]; });
              var subPrice = Math.round(sub.price * (priceRatios[sub.id] || 1));
              if (a.spent + subPrice <= a.budget && rng() < 0.65) {
                state.stock[sub.id] -= 1; state.sold[sub.id] += 1; state.substituted++;
                a.basket.push({ id: sub.id, qty: 1, price: subPrice, substitutedFor: p.id });
                a.spent += subPrice;
                logEvent('substitute', { id: a.id, wanted: p.id, took: sub.id });
              } else logEvent('stockout_leave', { id: a.id, product: p.id });
            } else {
              logEvent(available < 1 ? 'stockout_leave' : 'budget_skip', { id: a.id, product: p.id });
            }
            a.list.shift(); a.target = null;
          }
        } else if (a.state === 'queueing') {
          moveAlongPath(a, speed);
          var waited = state.timeMin - a.queueSince;
          var posInQueue = state.checkoutQueues[a.checkout].indexOf(a.id);
          if (posInQueue === 0 && (!a.path || !a.path.length)) {
            a.state = 'paying'; a.payTicks = Math.max(2, Math.round(a.basket.length * 1.5));
          } else if (waited > a.patienceMin && posInQueue > 0) {
            state.checkoutQueues[a.checkout].splice(posInQueue, 1);
            a.state = 'done'; state.abandoned++;
            // Abandoned basket returns to shelves (impulse counters too).
            a.basket.forEach(function (b) {
              state.stock[b.id] += b.qty; state.sold[b.id] -= b.qty;
              if (b.impulse) { state.impulseItems--; state.impulseRevenue -= b.price * b.qty; }
            });
            logEvent('abandon_queue', { id: a.id, waitedMin: round(waited, 1) });
          }
        } else if (a.state === 'paying') {
          if (--a.payTicks <= 0) {
            state.checkoutQueues[a.checkout].shift();
            // Loyalty coupon: members with a >=5,000 HUF basket redeem a 5%
            // coupon (cap 750 HUF) with 75% probability. The discount is a
            // real revenue cost, partly offsetting impulse/household lift.
            a.couponDiscount = 0;
            if (behaviour.loyalty && a.loyaltyMember && a.spent >= 5000 && rng() < 0.75) {
              a.couponDiscount = Math.min(750, Math.round(a.spent * 0.05));
              state.couponsRedeemed++;
              state.couponDiscountHuf += a.couponDiscount;
              logEvent('coupon_redeemed', { id: a.id, discountHuf: a.couponDiscount, basketHuf: a.spent });
            }
            state.served++; state.revenue += a.spent - a.couponDiscount; a.state = 'done';
            if (behaviourOn) {
              logEvent('paid', { id: a.id, amount: a.spent - a.couponDiscount,
                items: a.basket.length, couponDiscount: a.couponDiscount,
                householdSize: a.householdSize });
            } else {
              logEvent('paid', { id: a.id, amount: a.spent, items: a.basket.length });
            }
          }
        }
      });
      // Recycle finished agents through the pool.
      for (var i = state.agents.length - 1; i >= 0; i--) {
        if (state.agents[i].state === 'done') { pool.release(state.agents[i]); state.agents.splice(i, 1); }
      }
      return state;
    }
    return {
      state: state, queue: queue, pool: pool,
      scheduleSpawns: function (count, startMin, endMin) {
        for (var i = 0; i < count; i++) {
          // Intraday-shaped arrivals via rejection on the footfall curve.
          var t;
          do { t = rng.range(startMin, endMin); }
          while (rng() > intradayShare(8 + t / 60) / 0.115);
          queue.push(round(t, 2), 'spawn', {});
        }
      },
      scheduleRestock: function (timeMin, product, qty) { queue.push(timeMin, 'restock', { product: product, qty: qty }); },
      restockPriorities: function () {
        return products.map(function (p) {
          var cover = p.stock > 0 ? state.stock[p.id] / p.stock : 0;
          return { product: p.id, stockLeft: state.stock[p.id], coverRatio: round(cover, 2),
            priority: round((1 - cover) * (p.shelfLifeDays <= 2 ? 1.4 : 1), 2) };
        }).sort(function (a, b) { return b.priority - a.priority; });
      },
      run: function (minutes) {
        var steps = Math.round(minutes / DT_MIN);
        for (var i = 0; i < steps; i++) step();
        return this.summary();
      },
      step: step,
      summary: function () {
        return { ticks: state.tick, timeMin: round(state.timeMin, 1), served: state.served,
          abandoned: state.abandoned, substituted: state.substituted, revenue: state.revenue,
          sold: Object.assign({}, state.sold), stockLeft: Object.assign({}, state.stock),
          activeAgents: state.agents.length, events: state.log.length,
          behaviour: {
            impulseItems: state.impulseItems, impulseRevenue: state.impulseRevenue,
            loyaltyMembers: state.loyaltyMembers, couponsRedeemed: state.couponsRedeemed,
            couponDiscountHuf: state.couponDiscountHuf,
            householdParties: state.householdParties, householdMembers: state.householdMembers
          },
          pool: pool.stats() };
      },
      serialize: function () {
        return JSON.stringify({ tick: state.tick, timeMin: state.timeMin, stock: state.stock,
          sold: state.sold, served: state.served, abandoned: state.abandoned,
          substituted: state.substituted, revenue: state.revenue, rngState: rng.state(),
          impulseItems: state.impulseItems, couponsRedeemed: state.couponsRedeemed,
          householdParties: state.householdParties,
          queue: queue.toJSON(), logLength: state.log.length });
      }
    };
  }
  // Replay: deterministic re-run; hash of the event log proves identity.
  function replayHash(log) {
    var h = 0x811c9dc5, s = JSON.stringify(log);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  /* ================= adaptive render quality ================= */
  function createQualityController(opts) {
    var targetFps = (opts && opts.targetFps) || 50;
    var level = 2; // 2 high, 1 medium, 0 low
    var ema = 16.7, frames = 0, lastChange = 0;
    return {
      frame: function (dtMs, now) {
        ema = ema * 0.92 + dtMs * 0.08; frames++;
        var fps = 1000 / Math.max(1, ema);
        if (now - lastChange > 1500) {
          if (fps < targetFps - 12 && level > 0) { level--; lastChange = now; }
          else if (fps > targetFps + 8 && level < 2) { level++; lastChange = now; }
        }
        return { fps: round(fps, 1), level: level, label: ['low', 'medium', 'high'][level],
          shadows: level >= 1, labels: level >= 1, particles: level >= 2, dprCap: [1, 1.25, 1.5][level] };
      },
      level: function () { return level; }
    };
  }

  var api = {
    VERSION: '1.3.0',
    mulberry32: mulberry32, hashSeed: hashSeed,
    EventQueue: EventQueue, ObjectPool: ObjectPool, SpatialHash: SpatialHash,
    findPath: findPath, makeGrid: makeGrid,
    INTRADAY: INTRADAY, intradayShare: intradayShare, intradayCumulative: intradayCumulative,
    CROSS_ELASTICITY: CROSS_ELASTICITY, crossElasticityFactor: crossElasticityFactor,
    spoilageCohorts: spoilageCohorts, queueConversion: queueConversion,
    ensembleForecast: ensembleForecast, paretoOptimize: paretoOptimize,
    stockoutClassifier: stockoutClassifier, segmentCustomers: segmentCustomers,
    syntheticCustomers: syntheticCustomers,
    psi: psi, ksTest: ksTest, cusum: cusum, driftReport: driftReport,
    abPower: abPower, adaptiveDifficulty: adaptiveDifficulty,
    EVENT_DECK: EVENT_DECK, drawEvents: drawEvents,
    securityRiskScore: securityRiskScore, detectionRules: detectionRules,
    copilotPlan: copilotPlan, copilotScreen: copilotScreen, copilotExplain: copilotExplain,
    createStoreSimulation: createStoreSimulation,
    replayHash: replayHash, createQualityController: createQualityController,
    _internals: { gbmFit: gbmFit, ridgeFit: ridgeFit, featuresOf: featuresOf, normalInv: normalInv }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.FreshForecastIntelligence = api;
})(typeof window !== 'undefined' ? window : globalThis);
