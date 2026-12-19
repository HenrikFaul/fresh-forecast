/**
 * Fresh Forecast — Dynatrace-style observability UI components.
 * Pure string renderers (no DOM dependency): the game UI can inject the
 * returned HTML/SVG into its Data Room view, and tests can snapshot them.
 * Data shape = GET /api/observability payload (see lib/handlers.mjs).
 */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const OBS_CSS = `
.ff-obs{font:13px/1.5 system-ui,sans-serif;color:#e8eefc;background:#0b1220;border-radius:14px;padding:14px}
.ff-obs h3{margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8fa3c8}
.ff-obs .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
.ff-obs .kpi{background:#16223c;border-radius:10px;padding:8px}.ff-obs .kpi b{display:block;font-size:18px}
.ff-obs .kpi span{color:#8fa3c8;font-size:11px}
.ff-obs .span-row{display:grid;grid-template-columns:180px 1fr 64px;gap:8px;align-items:center;margin:3px 0;font-size:11.5px}
.ff-obs .bar{position:relative;height:13px;background:#0d1730;border-radius:4px}
.ff-obs .fill{position:absolute;top:0;height:100%;border-radius:4px;background:#2f7fe0}
.ff-obs .fill.err{background:#e30613}
.ff-obs .log{font-family:ui-monospace,Consolas,monospace;font-size:11px;white-space:pre-wrap;max-height:220px;overflow:auto}
.ff-obs .lvl-error{color:#ff7a85}.ff-obs .lvl-warn{color:#f2a93b}.ff-obs .lvl-info{color:#8fa3c8}
.ff-obs .lineage{display:flex;gap:8px;align-items:stretch}
.ff-obs .stage{flex:1;background:#16223c;border-radius:10px;padding:10px;text-align:center}
.ff-obs .stage b{display:block;font-size:16px}.ff-obs .arrow{align-self:center;color:#8fa3c8}
.ff-obs .stalled{outline:2px solid #e30613}
@media(max-width:700px){.ff-obs .kpis{grid-template-columns:repeat(2,1fr)}.ff-obs .span-row{grid-template-columns:110px 1fr 52px}}
`;

export function renderKpis(status) {
  const items = [['Traces', status.traces], ['Spans', status.spans],
    ['Error rate', `${status.errorRatePct}%`], ['p95 span', `${status.p95SpanMs} ms`]];
  return `<div class="kpis">${items.map(([k, v]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>`;
}

export function renderServiceMapSvg(serviceMap) {
  const nodes = serviceMap?.nodes || [], edges = serviceMap?.edges || [];
  const W = 640, H = Math.max(170, nodes.length * 46 + 30), pos = {};
  nodes.forEach((n, i) => { pos[n.service] = { x: i % 2 ? W - 170 : 100, y: 38 + i * 42 }; });
  const edgeSvg = edges.map((e) => {
    const a = pos[e.from], b = pos[e.to]; if (!a || !b) return '';
    const bad = e.errorRatePct > 0;
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${bad ? '#e30613' : '#2f7fe0'}" stroke-width="${bad ? 2.5 : 1.5}" opacity=".7"/>`
      + `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 4}" fill="#8fa3c8" font-size="10" text-anchor="middle">${e.calls} calls · p95 ${e.p95Ms}ms${bad ? ` · ${e.errorRatePct}% err` : ''}</text>`;
  }).join('');
  const nodeSvg = nodes.map((n) => {
    const p = pos[n.service], bad = n.errorRatePct > 0;
    return `<circle cx="${p.x}" cy="${p.y}" r="17" fill="${bad ? '#e30613' : '#0050aa'}" stroke="#fce300" stroke-width="1.5"/>`
      + `<text x="${p.x}" y="${p.y + 32}" fill="#e8eefc" font-size="11" text-anchor="middle">${esc(n.service)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Service map" style="width:100%;height:auto">${edgeSvg}${nodeSvg}</svg>`;
}

export function renderWaterfall(trace) {
  if (!trace?.spans?.length) return '<p>No trace selected.</p>';
  const t0 = Math.min(...trace.spans.map((s) => s.startMs ?? 0));
  const spans = trace.spans.map((s) => ({ ...s, relStart: (s.startMs ?? t0) - t0 }));
  const total = Math.max(...spans.map((s) => s.relStart + s.durationMs), 1);
  const rows = spans.map((sp) => `<div class="span-row"><span title="${esc(sp.error || '')}">${esc(sp.service)}<br><span style="color:#8fa3c8">${esc(sp.operation)}</span></span>`
    + `<div class="bar"><div class="fill ${sp.status === 'error' ? 'err' : ''}" style="left:${(sp.relStart / total) * 100}%;width:${Math.max((sp.durationMs / total) * 100, 1.5)}%"></div></div>`
    + `<span>${sp.durationMs} ms</span></div>`).join('');
  return `<p style="color:#8fa3c8;font-size:11px">${esc(trace.traceId)} · ${esc(trace.requestId)} · ${total} ms</p>${rows}`;
}

export function renderLineage(stages) {
  const list = (stages || []).slice(-3);
  if (!list.length) return '<p>No pipeline run recorded yet.</p>';
  return `<div class="lineage">${list.map((st, i) => `${i ? '<span class="arrow">→</span>' : ''}`
    + `<div class="stage ${st.status === 'stalled' ? 'stalled' : ''}"><span style="color:#8fa3c8">${esc(String(st.layer).toUpperCase())}</span>`
    + `<b>${Number(st.rows || 0).toLocaleString()}</b>rows<br><span style="color:#8fa3c8">${esc(st.status)}${st.quarantined ? ` · ${st.quarantined} quarantined` : ''}</span></div>`).join('')}</div>`;
}

export function renderLogs(logs) {
  return `<div class="log">${(logs || []).slice(-30).map((l) =>
    `<div class="lvl-${esc(l.level)}">${esc(String(l.level).toUpperCase().padEnd(5))} [${esc(l.traceId || '')}] ${esc(l.message)}</div>`).join('')}</div>`;
}

/** Full panel for the game's Data Room. `data` = /api/observability payload. */
export function renderObservabilityPanel(data) {
  const trace = data.recentTraces?.[data.recentTraces.length - 1];
  return `<style>${OBS_CSS}</style><div class="ff-obs">
    <h3>Observability — Dynatrace-style (in-process demo)</h3>
    ${renderKpis(data.status)}
    <h3>Service map</h3>${renderServiceMapSvg(data.serviceMap)}
    <h3>Latest trace waterfall</h3>${renderWaterfall(trace)}
    <h3>Data lineage — Bronze → Silver → Gold</h3>${renderLineage(data.status.lineageStages)}
    <h3>Structured logs</h3>${renderLogs(data.recentLogs)}
  </div>`;
}
