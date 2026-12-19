/**
 * Fresh Forecast REST API — pure handler logic (framework-free).
 * Vercel adapters in ../api/*.mjs delegate here; tests call handle() directly.
 * Every response carries x-request-id; every call creates a trace + logs.
 */
import { DEPARTMENTS, PRODUCTS, MODEL_CARD, listProducts, forecastDemand, simulateDay, evaluateABTest, checkDataQuality } from './core.mjs';
import { store, startTrace, withSpan, newId, recordPipelineRun, simulateIncident } from './observability.mjs';
import { TokenBucketLimiter, INCIDENT_RATE_LIMIT, MAX_BODY_BYTES, sanitizeInput,
  rejectUnknownFields, bodySizeBytes, corsHeaders, API_SECURITY_HEADERS, AuditChain } from './security.mjs';

/* Security layer (implemented, demo-grade where noted): per-client token
 * bucket rate limiting, input sanitisation + field allowlists, body-size
 * cap, narrowed CORS, security headers, safe errors, hash-chained audit.
 * Production: gateway/WAF rate limiting + signed audit heads to WORM/SIEM. */
export const rateLimiter = new TokenBucketLimiter();
export const incidentLimiter = new TokenBucketLimiter(INCIDENT_RATE_LIMIT);
export const auditChain = new AuditChain();
const ALLOWED_FIELDS = {
  'POST /api/forecast': ['productId', 'horizonDays', 'startWeekday', 'temperatureC', 'discountPct', 'model', 'seed', 'payday', 'holiday'],
  'POST /api/simulate': ['seed', 'weekday', 'temperatureC', 'payday', 'holiday', 'decisions', 'checkouts', 'abTestEnabled'],
  'POST /api/ab-test': ['controlVisitors', 'controlConversions', 'variantVisitors', 'variantConversions'],
  'POST /api/data-quality': ['records'],
  'POST /api/observability/incident': ['type'],
};

export const ROUTES = {
  'GET /api/health': 'Liveness + version + uptime',
  'GET /api/products': 'Product catalogue (?dept=dairy)',
  'POST /api/forecast': 'Demand forecast for one product',
  'POST /api/simulate': 'Simulate one trading day',
  'POST /api/ab-test': 'Evaluate an A/B test (two-proportion z-test)',
  'POST /api/data-quality': 'Bronze->Silver data-quality checks',
  'GET /api/observability': 'Traces, service map, logs, lineage, incidents',
  'POST /api/observability/incident': 'Simulate an incident (demo)',
  'GET /api/security': 'Security posture: controls, rate limits, audit-chain integrity',
};

const startedAt = Date.now();

class HttpError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}

function requireFields(body, fields) {
  const missing = fields.filter((f) => body?.[f] == null);
  if (missing.length) throw new HttpError(400, 'validation_error', `Missing required field(s): ${missing.join(', ')}`, { missing });
}
function numIn(body, field, { min, max, integer = false } = {}) {
  if (body[field] == null) return;
  const v = Number(body[field]);
  if (!Number.isFinite(v) || (integer && !Number.isInteger(v)) || (min != null && v < min) || (max != null && v > max)) {
    throw new HttpError(400, 'validation_error', `Field ${field} must be ${integer ? 'an integer' : 'a number'}${min != null ? ` >= ${min}` : ''}${max != null ? ` and <= ${max}` : ''}`, { field, value: body[field] });
  }
  body[field] = v;
}

async function dispatch(route, { query, body, trace }) {
  switch (route) {
    case 'GET /api/health':
      return { status: 'ok', service: 'fresh-forecast-api', version: '1.0.0', uptimeSec: Math.round((Date.now() - startedAt) / 1000), routes: ROUTES };
    case 'GET /api/products': {
      const dept = query.dept || null;
      if (dept && !DEPARTMENTS.some((d) => d.id === dept)) throw new HttpError(400, 'validation_error', `Unknown dept: ${dept}`, { allowed: DEPARTMENTS.map((d) => d.id) });
      return { departments: DEPARTMENTS, products: listProducts({ dept }), count: listProducts({ dept }).length, currency: 'HUF' };
    }
    case 'POST /api/forecast': {
      requireFields(body, ['productId']);
      numIn(body, 'horizonDays', { min: 1, max: 28, integer: true });
      numIn(body, 'startWeekday', { min: 0, max: 6, integer: true });
      numIn(body, 'temperatureC', { min: -20, max: 45 });
      numIn(body, 'discountPct', { min: 0, max: 90 });
      if (body.model && !['naive', 'moving_average', 'regression'].includes(body.model)) {
        throw new HttpError(400, 'validation_error', 'model must be naive | moving_average | regression');
      }
      return withSpan(trace, { service: 'forecast-engine', operation: 'forecastDemand', attributes: { productId: body.productId, model: body.model || 'regression' } },
        async () => forecastDemand(body));
    }
    case 'POST /api/simulate': {
      numIn(body, 'weekday', { min: 0, max: 6, integer: true });
      numIn(body, 'temperatureC', { min: -20, max: 45 });
      const result = await withSpan(trace, { service: 'simulation-engine', operation: 'simulateDay' },
        async () => simulateDay(body || {}));
      recordPipelineRun({
        bronzeRows: PRODUCTS.length * 96, silverRows: PRODUCTS.length * 96 - 7,
        goldRows: PRODUCTS.length, quarantined: 7, source: 'pos-feed(simulated)',
      });
      return result;
    }
    case 'POST /api/ab-test': {
      requireFields(body, ['controlVisitors', 'controlConversions', 'variantVisitors', 'variantConversions']);
      for (const f of ['controlVisitors', 'controlConversions', 'variantVisitors', 'variantConversions']) numIn(body, f, { min: 0, integer: true });
      return withSpan(trace, { service: 'experimentation', operation: 'evaluateABTest' }, async () => evaluateABTest(body));
    }
    case 'POST /api/data-quality': {
      requireFields(body, ['records']);
      if (!Array.isArray(body.records) || body.records.length > 5000) throw new HttpError(400, 'validation_error', 'records must be an array of at most 5000 rows');
      return withSpan(trace, { service: 'data-quality', operation: 'silver.validate' }, async () => checkDataQuality(body.records));
    }
    case 'GET /api/observability':
      return {
        note: 'Dynatrace-style observability implemented in-process for the demo; not Dynatrace itself.',
        status: store.status(),
        serviceMap: store.serviceMap(),
        recentTraces: store.traces.slice(-10),
        recentLogs: store.logs.slice(-50),
        modelCard: MODEL_CARD,
      };
    case 'POST /api/observability/incident': {
      const type = body?.type || 'stalled_stage';
      if (!['latency_spike', 'error_burst', 'stalled_stage'].includes(type)) throw new HttpError(400, 'validation_error', 'type must be latency_spike | error_burst | stalled_stage');
      return simulateIncident(type);
    }
    case 'GET /api/security': {
      const verify = auditChain.verify();
      return {
        honesty: 'Controls below run in this code. Rate limiting and the audit chain are in-memory per instance (demo-grade); no live SOC/SIEM/WAF is claimed.',
        controls: {
          headers: 'CSP/HSTS/nosniff/referrer/permissions/frame-ancestors via vercel.json + API security headers',
          validation: 'Field allowlists, type/range checks, sanitisation, prototype-pollution guard, 64 KiB body cap',
          rateLimiting: 'Token bucket 60 req/min per client (incident endpoint 5/min), 429 + Retry-After',
          cors: 'Allowlist echo only (localhost + ALLOWED_ORIGINS), no wildcard',
          errors: 'Structured errors, generic 500, no stack traces',
          audit: 'SHA-256 hash-chained audit log with integrity verification',
        },
        audit: { entries: auditChain.entries.length, integrity: verify },
        recentAudit: auditChain.entries.slice(-10),
      };
    }
    default:
      throw new HttpError(404, 'not_found', `No route ${route}`, { routes: Object.keys(ROUTES) });
  }
}

/**
 * handle({ method, path, query, body, headers }) -> { status, headers, body }
 * Pure and testable; the Vercel adapter only translates req/res.
 */
export async function handle({ method = 'GET', path = '/', query = {}, body = {}, headers = {} } = {}) {
  const requestId = headers['x-request-id'] || headers['X-Request-Id'] || newId('req');
  const route = `${method.toUpperCase()} ${path}`;
  const trace = startTrace(requestId, route);
  const origin = headers.origin || headers.Origin;
  const baseHeaders = {
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
    'x-trace-id': trace.traceId,
    ...API_SECURITY_HEADERS,
    ...corsHeaders(origin),
  };
  if (method.toUpperCase() === 'OPTIONS') return { status: 204, headers: baseHeaders, body: null };
  const clientKey = String(headers['x-forwarded-for'] || headers['x-real-ip'] || 'local').split(',')[0].trim();
  const limiter = route === 'POST /api/observability/incident' ? incidentLimiter : rateLimiter;
  const limit = limiter.consume(clientKey);
  baseHeaders['x-ratelimit-remaining'] = String(limit.remaining);
  if (!limit.allowed) {
    auditChain.append({ type: 'api.rate_limited', actor: clientKey, detail: route });
    return { status: 429, headers: { ...baseHeaders, 'retry-after': String(limit.retryAfterSec) },
      body: { ok: false, requestId, traceId: trace.traceId,
        error: { code: 'rate_limited', message: 'Too many requests — retry after ' + limit.retryAfterSec + 's', details: null } } };
  }
  try {
    const data = await withSpan(trace, { service: 'api-gateway', operation: route }, async () => {
      if (!ROUTES[route]) {
        const knownPath = Object.keys(ROUTES).some((r) => r.endsWith(` ${path}`));
        throw new HttpError(knownPath ? 405 : 404, knownPath ? 'method_not_allowed' : 'not_found', `No route ${route}`, { routes: Object.keys(ROUTES) });
      }
      let cleanBody = body || {};
      if (method.toUpperCase() === 'POST') {
        if (bodySizeBytes(cleanBody) > MAX_BODY_BYTES) {
          throw new HttpError(413, 'payload_too_large', 'Request body exceeds 64 KiB');
        }
        const sanitized = sanitizeInput(cleanBody);
        if (!sanitized.ok) throw new HttpError(400, 'validation_error', sanitized.error);
        cleanBody = sanitized.value;
        const unknown = ALLOWED_FIELDS[route] ? rejectUnknownFields(cleanBody, ALLOWED_FIELDS[route]) : null;
        if (unknown) throw new HttpError(400, 'validation_error', unknown);
      }
      const data = await dispatch(route, { query, body: cleanBody, trace });
      auditChain.append({ type: 'api.request', actor: clientKey, detail: route + ' 200' });
      return data;
    });
    return { status: 200, headers: baseHeaders, body: { ok: true, requestId, traceId: trace.traceId, data } };
  } catch (err) {
    const known = err instanceof HttpError;
    const status = known ? err.status : 500;
    store.log('error', `${route} -> ${status}: ${err.message}`, { traceId: trace.traceId, requestId });
    auditChain.append({ type: 'api.error', actor: clientKey, detail: route + ' ' + status });
    return {
      status, headers: baseHeaders,
      body: { ok: false, requestId, traceId: trace.traceId, error: known
        ? { code: err.code, message: err.message, details: err.details || null }
        : { code: 'internal_error', message: 'Internal error — quote the request ID', details: null } },
    };
  }
}

/** Vercel serverless adapter factory: export default vercelHandler('/api/forecast') */
export function vercelHandler(path) {
  return async (req, res) => {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch {
        res.setHeader('content-type', 'application/json; charset=utf-8');
        for (const [k, v] of Object.entries(API_SECURITY_HEADERS)) res.setHeader(k, v);
        res.status(400); res.json({ ok: false, error: { code: 'validation_error', message: 'Malformed JSON body', details: null } });
        return;
      }
    }
    const query = req.query || Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
    const out = await handle({ method: req.method, path, query, body: body || {}, headers: req.headers || {} });
    for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v);
    res.status(out.status);
    if (out.body == null) res.end(); else res.json(out.body);
  };
}
