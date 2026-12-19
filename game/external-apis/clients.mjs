/**
 * Key-free, registration-free external API clients for Fresh Forecast.
 * No API keys are used or needed. Every client has: timeout (AbortController),
 * in-memory TTL cache, retry with backoff, circuit breaker, structured log
 * hooks, and a deterministic fallback so the demo never breaks offline.
 *
 * Providers (all free, no signup):
 *  - Open-Meteo        weather forecast for Budapest   https://open-meteo.com
 *  - Nager.Date        Hungarian public holidays       https://date.nager.at
 *  - Frankfurter       EUR/HUF reference rate (ECB)    https://frankfurter.dev
 *  - Open Food Facts   product search                  https://world.openfoodfacts.org
 */
import { CircuitBreaker, withRetry, store } from '../lib/observability.mjs';

const cache = new Map();
const breakers = new Map();
const breakerFor = (name) => {
  if (!breakers.has(name)) breakers.set(name, new CircuitBreaker({ name, failureThreshold: 3, resetMs: 60000 }));
  return breakers.get(name);
};

export function clearCache() { cache.clear(); }
export function breakerStatus() { return [...breakers.values()].map((b) => b.snapshot()); }

async function fetchJson(name, url, { timeoutMs = 6000, cacheTtlMs = 10 * 60 * 1000, headers = {}, trace = null } = {}) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < cacheTtlMs) {
    store.log('info', `${name} cache hit`, { traceId: trace?.traceId, requestId: trace?.requestId, provider: name });
    return { data: hit.data, source: 'cache', latencyMs: 0 };
  }
  const started = Date.now();
  const data = await breakerFor(name).exec(() =>
    withRetry(async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json', ...headers } });
        if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
        return await res.json();
      } finally { clearTimeout(timer); }
    }, { retries: 2, baseDelayMs: 200, trace, label: name }));
  const latencyMs = Date.now() - started;
  cache.set(url, { at: Date.now(), data });
  store.log('info', `${name} ok in ${latencyMs}ms`, { traceId: trace?.traceId, requestId: trace?.requestId, provider: name, latencyMs });
  return { data, source: 'live', latencyMs };
}

async function withFallback(name, fn, fallback, trace) {
  try {
    const out = await fn();
    return { provider: name, ok: true, ...out };
  } catch (err) {
    store.log('warn', `${name} failed, using fallback: ${err.message}`, { traceId: trace?.traceId, requestId: trace?.requestId, provider: name });
    return { provider: name, ok: false, source: 'fallback', error: err.message, data: fallback };
  }
}

/** Budapest weather: current + 7-day daily max/min + precipitation. */
export async function getBudapestWeather({ trace = null } = {}) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402'
    + '&current=temperature_2m,precipitation,weather_code'
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Europe%2FBudapest&forecast_days=7';
  return withFallback('open-meteo', async () => {
    const { data, source, latencyMs } = await fetchJson('open-meteo', url, { trace });
    const days = data.daily.time.map((date, i) => ({
      date, tempMaxC: data.daily.temperature_2m_max[i], tempMinC: data.daily.temperature_2m_min[i],
      precipitationMm: data.daily.precipitation_sum[i],
    }));
    return { source, latencyMs, data: { city: 'Budapest', currentTempC: data.current.temperature_2m, days } };
  }, { city: 'Budapest', currentTempC: 21, days: [], note: 'fallback: seasonal default' }, trace);
}

/** Hungarian public holidays for a year (payday/holiday demand feature). */
export async function getHungarianHolidays(year = new Date().getFullYear(), { trace = null } = {}) {
  const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/HU`;
  return withFallback('nager-date', async () => {
    const { data, source, latencyMs } = await fetchJson('nager-date', url, { trace, cacheTtlMs: 24 * 3600 * 1000 });
    return { source, latencyMs, data: data.map((h) => ({ date: h.date, name: h.localName, nameEn: h.name })) };
  }, [], trace);
}

/** EUR/HUF reference rate (import-cost / margin scenario feature). */
export async function getEurHufRate({ trace = null } = {}) {
  const url = 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=HUF';
  return withFallback('frankfurter', async () => {
    const { data, source, latencyMs } = await fetchJson('frankfurter', url, { trace, cacheTtlMs: 3600 * 1000 });
    return { source, latencyMs, data: { base: 'EUR', quote: 'HUF', rate: data.rates.HUF, date: data.date } };
  }, { base: 'EUR', quote: 'HUF', rate: 400, date: null, note: 'fallback: round-number planning rate' }, trace);
}

/** Open Food Facts product search (assortment enrichment demo). */
export async function searchFoodProducts(query = 'milk', { trace = null, pageSize = 5 } = {}) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}`
    + `&search_simple=1&action=process&json=1&page_size=${pageSize}&fields=product_name,brands,nutriscore_grade,quantity`;
  return withFallback('open-food-facts', async () => {
    const { data, source, latencyMs } = await fetchJson('open-food-facts', url, {
      trace, timeoutMs: 10000,
      headers: { 'user-agent': 'FreshForecast-PortfolioDemo/1.0 (educational; no key)' },
    });
    return {
      source, latencyMs,
      data: (data.products || []).map((p) => ({
        name: p.product_name || '(unnamed)', brand: p.brands || null,
        nutriScore: p.nutriscore_grade || null, quantity: p.quantity || null,
      })),
    };
  }, [], trace);
}

/** One call for the game briefing screen: weather + holiday flag + FX. */
export async function getBriefingSignals({ date = new Date(), trace = null } = {}) {
  const [weather, holidays, fx] = await Promise.all([
    getBudapestWeather({ trace }),
    getHungarianHolidays(date.getFullYear(), { trace }),
    getEurHufRate({ trace }),
  ]);
  const iso = date.toISOString().slice(0, 10);
  const holidayToday = Array.isArray(holidays.data) ? holidays.data.find((h) => h.date === iso) || null : null;
  return {
    date: iso,
    temperatureC: weather.data?.currentTempC ?? 21,
    weather, holidayToday, isHoliday: Boolean(holidayToday), eurHuf: fx,
    sources: { weather: weather.source, holidays: holidays.source, fx: fx.source },
  };
}
