/**
 * Fresh Forecast — observability core (Dynatrace-STYLE, not Dynatrace).
 *
 * Implements the concepts a Dynatrace / OpenTelemetry user would recognise:
 *  - traces made of spans (service, operation, start, duration, status)
 *  - request IDs propagated end to end (x-request-id)
 *  - structured JSON logs correlated by traceId
 *  - service map aggregation (calls, error rate, p50/p95 latency per edge)
 *  - retry with backoff + circuit breaker for outbound calls
 *  - data lineage Bronze -> Silver -> Gold with per-stage row counts
 *  - incident simulation (latency spike / error burst / stalled stage)
 *
 * Honest scope: in-memory ring buffers for a portfolio demo. No agent,
 * no OneAgent, no Grail — the production mapping is documented in
 * observability/README.md.
 */

let counter = 0;
export function newId(prefix = 'req') {
  counter = (counter + 1) % 1e6;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

const now = () => Date.now();

export class ObservabilityStore {
  constructor({ maxTraces = 200, maxLogs = 500 } = {}) {
    this.traces = []; this.logs = [];
    this.maxTraces = maxTraces; this.maxLogs = maxLogs;
    this.lineage = [];
    this.incidents = [];
  }
  addTrace(trace) {
    this.traces.push(trace);
    if (this.traces.length > this.maxTraces) this.traces.splice(0, this.traces.length - this.maxTraces);
    return trace;
  }
  log(level, message, fields = {}) {
    const entry = { ts: new Date().toISOString(), level, message, ...fields };
    this.logs.push(entry);
    if (this.logs.length > this.maxLogs) this.logs.splice(0, this.logs.length - this.maxLogs);
    return entry;
  }
  recordLineage(stage) { this.lineage.push({ ts: new Date().toISOString(), ...stage }); return stage; }

  /** Aggregate spans into a service map: nodes + edges with RED metrics. */
  serviceMap() {
    const nodes = new Map(), edges = new Map();
    for (const trace of this.traces) {
      const byId = new Map(trace.spans.map((s) => [s.spanId, s]));
      for (const span of trace.spans) {
        const n = nodes.get(span.service) || { service: span.service, calls: 0, errors: 0, durations: [] };
        n.calls++; if (span.status === 'error') n.errors++;
        n.durations.push(span.durationMs); nodes.set(span.service, n);
        const parent = span.parentSpanId ? byId.get(span.parentSpanId) : null;
        if (parent && parent.service !== span.service) {
          const key = `${parent.service}->${span.service}`;
          const e = edges.get(key) || { from: parent.service, to: span.service, calls: 0, errors: 0, durations: [] };
          e.calls++; if (span.status === 'error') e.errors++;
          e.durations.push(span.durationMs); edges.set(key, e);
        }
      }
    }
    const finish = (x) => {
      const sorted = [...x.durations].sort((a, b) => a - b);
      const pct = (q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0;
      return { ...x, durations: undefined, errorRatePct: x.calls ? Math.round((x.errors / x.calls) * 1000) / 10 : 0, p50Ms: pct(0.5), p95Ms: pct(0.95) };
    };
    return { nodes: [...nodes.values()].map(finish), edges: [...edges.values()].map(finish) };
  }

  status() {
    const spans = this.traces.flatMap((t) => t.spans);
    const errors = spans.filter((s) => s.status === 'error').length;
    const durations = spans.map((s) => s.durationMs).sort((a, b) => a - b);
    return {
      traces: this.traces.length, spans: spans.length,
      errorRatePct: spans.length ? Math.round((errors / spans.length) * 1000) / 10 : 0,
      p95SpanMs: durations.length ? durations[Math.min(durations.length - 1, Math.floor(0.95 * durations.length))] : 0,
      logs: this.logs.length,
      recentIncidents: this.incidents.slice(-5),
      lineageStages: this.lineage.slice(-9),
    };
  }
}

/** Shared singleton for the API process (per serverless instance). */
export const store = new ObservabilityStore();

/**
 * Run `fn` inside a span. Records duration/status, logs start/end,
 * and rethrows errors after marking the span.
 */
export async function withSpan(trace, { service, operation, parentSpanId = null, attributes = {} }, fn) {
  const span = {
    spanId: newId('span'), parentSpanId, service, operation,
    startTs: new Date().toISOString(), startMs: now(),
    durationMs: 0, status: 'ok', attributes,
  };
  trace.spans.push(span);
  store.log('info', `${service}.${operation} started`, { traceId: trace.traceId, requestId: trace.requestId, spanId: span.spanId });
  try {
    const result = await fn(span);
    span.durationMs = now() - span.startMs;
    store.log('info', `${service}.${operation} completed in ${span.durationMs}ms`, { traceId: trace.traceId, requestId: trace.requestId, spanId: span.spanId, durationMs: span.durationMs });
    return result;
  } catch (err) {
    span.durationMs = now() - span.startMs;
    span.status = 'error'; span.error = String(err?.message || err);
    store.log('error', `${service}.${operation} failed: ${span.error}`, { traceId: trace.traceId, requestId: trace.requestId, spanId: span.spanId, durationMs: span.durationMs });
    throw err;
  }
}

export function startTrace(requestId, rootOperation) {
  const trace = { traceId: newId('trace'), requestId: requestId || newId('req'), rootOperation, startedAt: new Date().toISOString(), spans: [] };
  store.addTrace(trace);
  return trace;
}

/* ---------------- retry + circuit breaker ---------------- */
export class CircuitBreaker {
  constructor({ failureThreshold = 3, resetMs = 30000, name = 'breaker' } = {}) {
    this.failureThreshold = failureThreshold; this.resetMs = resetMs; this.name = name;
    this.failures = 0; this.state = 'closed'; this.openedAt = 0;
  }
  async exec(fn) {
    if (this.state === 'open') {
      if (now() - this.openedAt < this.resetMs) throw new Error(`circuit open: ${this.name}`);
      this.state = 'half-open';
    }
    try {
      const out = await fn();
      this.failures = 0; this.state = 'closed';
      return out;
    } catch (err) {
      this.failures++;
      if (this.failures >= this.failureThreshold) { this.state = 'open'; this.openedAt = now(); }
      throw err;
    }
  }
  snapshot() { return { name: this.name, state: this.state, failures: this.failures }; }
}

export async function withRetry(fn, { retries = 2, baseDelayMs = 150, trace = null, label = 'call' } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try { return await fn(attempt); } catch (err) {
      lastErr = err;
      if (trace) store.log('warn', `${label} attempt ${attempt + 1} failed: ${err.message}`, { traceId: trace.traceId, requestId: trace.requestId, attempt: attempt + 1 });
      if (attempt < retries) await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** attempt));
    }
  }
  throw lastErr;
}

/* ---------------- lineage + incident simulation ---------------- */
/** Record a Bronze->Silver->Gold run; returns stage summary with drop reasons. */
export function recordPipelineRun({ bronzeRows, silverRows, goldRows, quarantined = 0, source = 'pos-feed' }) {
  const runId = newId('run');
  const stages = [
    { runId, layer: 'bronze', source, rows: bronzeRows, status: 'ok' },
    { runId, layer: 'silver', source, rows: silverRows, dropped: bronzeRows - silverRows, quarantined, status: quarantined > 0 ? 'warning' : 'ok' },
    { runId, layer: 'gold', source, rows: goldRows, status: 'ok' },
  ];
  stages.forEach((s) => store.recordLineage(s));
  return { runId, stages };
}

/**
 * Simulate an incident so the UI can show "where did the data stop?".
 * type: latency_spike | error_burst | stalled_stage
 */
export async function simulateIncident(type = 'stalled_stage') {
  const trace = startTrace(newId('req'), `incident:${type}`);
  const incident = { id: newId('inc'), type, startedAt: new Date().toISOString(), traceId: trace.traceId };
  try {
    await withSpan(trace, { service: 'api-gateway', operation: 'POST /api/simulate' }, async (root) => {
      await withSpan(trace, { service: 'ingestion', operation: 'bronze.load', parentSpanId: root.spanId }, async () => {
        if (type === 'latency_spike') await new Promise((r) => setTimeout(r, 120));
      });
      await withSpan(trace, { service: 'data-quality', operation: 'silver.validate', parentSpanId: root.spanId }, async () => {
        if (type === 'error_burst') throw new Error('schema drift: demand column type changed string->int');
        if (type === 'stalled_stage') throw new Error('silver.validate stalled: upstream POS feed late by 42 min (SLA 15 min)');
      });
      await withSpan(trace, { service: 'forecast-engine', operation: 'gold.aggregate', parentSpanId: root.spanId }, async () => {});
    });
    incident.status = 'recovered';
  } catch (err) {
    incident.status = 'active'; incident.rootCause = err.message;
    incident.stoppedAt = type === 'error_burst' || type === 'stalled_stage' ? 'silver.validate' : 'bronze.load';
  }
  store.incidents.push(incident);
  return { incident, trace };
}
