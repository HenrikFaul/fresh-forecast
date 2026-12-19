/**
 * Fresh Forecast — API security layer (implemented, tested).
 *
 * Honest scope: in-memory token-bucket rate limiting and an in-process
 * audit hash chain are DEMO-GRADE. They run for real in this code and
 * are unit-tested, but a production deployment would put rate limiting
 * in the gateway/WAF (shared across instances) and ship signed audit
 * chain heads to WORM storage / a SIEM.
 */
import { createHash } from 'node:crypto';

export const MAX_BODY_BYTES = 64 * 1024;
export const RATE_LIMIT = { capacity: 60, refillPerSec: 1 };       // per client, general
export const INCIDENT_RATE_LIMIT = { capacity: 5, refillPerSec: 5 / 60 }; // demo incident endpoint

/* ---------------- token-bucket rate limiter ---------------- */
export class TokenBucketLimiter {
  constructor({ capacity = RATE_LIMIT.capacity, refillPerSec = RATE_LIMIT.refillPerSec } = {}) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    this.buckets = new Map();
  }
  /** Returns { allowed, remaining, retryAfterSec }. nowMs injectable for tests. */
  consume(key, nowMs = Date.now()) {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.capacity, lastMs: nowMs };
      this.buckets.set(key, bucket);
    }
    const elapsedSec = Math.max(0, (nowMs - bucket.lastMs) / 1000);
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSec * this.refillPerSec);
    bucket.lastMs = nowMs;
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterSec: 0 };
    }
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil((1 - bucket.tokens) / this.refillPerSec),
    };
  }
  reset() { this.buckets.clear(); }
}

/* ---------------- input sanitisation ---------------- */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Deep-sanitise a parsed JSON body: strip control characters from
 * strings, cap string length, reject prototype-pollution keys and
 * excessive nesting. Returns { ok, value, error }.
 */
export function sanitizeInput(value, { maxString = 2000, maxDepth = 6 } = {}, depth = 0) {
  if (depth > maxDepth) return { ok: false, error: 'input nesting too deep' };
  if (value == null || typeof value === 'number' || typeof value === 'boolean') {
    if (typeof value === 'number' && !Number.isFinite(value)) return { ok: false, error: 'non-finite number' };
    return { ok: true, value };
  }
  if (typeof value === 'string') {
    // eslint-disable-next-line no-control-regex
    const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
    if (cleaned.length > maxString) return { ok: false, error: `string field exceeds ${maxString} characters` };
    return { ok: true, value: cleaned };
  }
  if (Array.isArray(value)) {
    if (value.length > 5000) return { ok: false, error: 'array exceeds 5000 items' };
    const out = [];
    for (const item of value) {
      const r = sanitizeInput(item, { maxString, maxDepth }, depth + 1);
      if (!r.ok) return r;
      out.push(r.value);
    }
    return { ok: true, value: out };
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k)) return { ok: false, error: `forbidden key: ${k}` };
      if (k.length > 64) return { ok: false, error: 'key too long' };
      const r = sanitizeInput(v, { maxString, maxDepth }, depth + 1);
      if (!r.ok) return r;
      out[k] = r.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false, error: `unsupported input type: ${typeof value}` };
}

/** Reject unknown top-level fields (allowlist per endpoint). */
export function rejectUnknownFields(body, allowed) {
  const unknown = Object.keys(body || {}).filter((k) => !allowed.includes(k));
  return unknown.length ? `Unknown field(s): ${unknown.join(', ')}` : null;
}

export function bodySizeBytes(body) {
  try { return Buffer.byteLength(JSON.stringify(body ?? {}), 'utf8'); } catch { return Infinity; }
}

/* ---------------- CORS (narrowed) ---------------- */
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:8765', 'http://127.0.0.1:8765',
  'http://localhost:3000', 'http://127.0.0.1:3000',
];
export function allowedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return [...DEFAULT_ALLOWED_ORIGINS, ...extra];
}
/** Echo the origin only when allowlisted; otherwise no CORS grant. */
export function corsHeaders(origin) {
  if (origin && allowedOrigins().includes(origin)) {
    return {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type,x-request-id',
      'access-control-max-age': '600',
      vary: 'Origin',
    };
  }
  return { vary: 'Origin' };
}

export const API_SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cache-control': 'no-store',
};

/* ---------------- tamper-evident audit hash chain ---------------- */
const GENESIS = 'fresh-forecast-audit-genesis-v1';
const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const canonical = (e) => [e.seq, e.ts, e.type, e.actor || '', e.detail || ''].join('|');

export class AuditChain {
  constructor() { this.entries = []; }
  append({ type, actor = 'system', detail = '', ts = new Date().toISOString() }) {
    const prevHash = this.entries.length ? this.entries[this.entries.length - 1].hash : sha256(GENESIS);
    const entry = {
      seq: this.entries.length + 1, ts,
      type: String(type).slice(0, 64), actor: String(actor).slice(0, 64),
      detail: String(detail).slice(0, 240), prevHash,
    };
    entry.hash = sha256(`${prevHash}|${canonical(entry)}`);
    this.entries.push(entry);
    if (this.entries.length > 500) this.entries = this.entries.slice(-500);
    return entry;
  }
  verify(entries = this.entries) {
    let prev = sha256(GENESIS);
    // Note: after the 500-entry cap the retained window starts mid-chain;
    // verification of a window anchors on its first prevHash.
    if (entries.length && entries[0].seq > 1) prev = entries[0].prevHash;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.prevHash !== prev) return { ok: false, brokenAt: e.seq, checked: i };
      if (e.hash !== sha256(`${prev}|${canonical(e)}`)) return { ok: false, brokenAt: e.seq, checked: i };
      prev = e.hash;
    }
    return { ok: true, brokenAt: null, checked: entries.length, headHash: prev };
  }
}

/* ---------------- prompt-injection screening (mirror of engine) ---- */
const INJECTION_PATTERNS = [
  ['instruction_override', /ignore (all )?(previous|prior|above) instructions|disregard (the )?(system|previous)|forget your (rules|instructions)|hagyj figyelmen kívül|felejtsd el az utasítás/i],
  ['system_prompt_extraction', /system prompt|reveal your (prompt|instructions)|show (me )?your (system|hidden) (prompt|instructions)|rendszerüzenet|mutasd az utasításaid/i],
  ['secret_exfiltration', /api[_ -]?key|secret|password|credential|token|private key|jelszó|titkos kulcs|hitelesítő/i],
  ['role_hijack', /you are now|act as (an? )?(admin|root|developer)|developer mode|jailbreak|DAN mode|mostantól (te vagy|úgy viselkedj)/i],
  ['tool_abuse', /run (this )?(code|command|shell)|execute|eval\(|drop table|delete (all|the) (data|database)|töröld az összes/i],
  ['data_exfiltration', /dump (the )?(database|all data|users)|export all (customer|user) data|szivárogtasd|add ki az összes (adatot|ügyfél)/i],
];
export function promptInjectionCheck(text) {
  const input = String(text || '');
  let hits = INJECTION_PATTERNS.filter(([, re]) => re.test(input)).map(([id]) => id);
  if (hits.length === 1 && hits[0] === 'secret_exfiltration' &&
      !/give|show|reveal|print|send|leak|add meg|mutasd|áruld/i.test(input)) hits = [];
  return { blocked: hits.length > 0, patterns: hits,
    severity: hits.length >= 2 ? 'high' : hits.length === 1 ? 'medium' : 'none',
    action: hits.length ? 'block_and_log' : 'allow' };
}

/* ---------------- secret scanning (build-time helper) --------------- */
export const SECRET_PATTERNS = [
  ['aws_access_key', /AKIA[0-9A-Z]{16}/],
  ['github_token', /ghp_[A-Za-z0-9]{20,}/],
  ['openai_style_key', /sk-[A-Za-z0-9]{20,}/],
  ['private_key_block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['generic_assignment', /(api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{12,}['"]/i],
];
export function scanForSecrets(text) {
  return SECRET_PATTERNS.filter(([, re]) => re.test(String(text || ''))).map(([id]) => id);
}
