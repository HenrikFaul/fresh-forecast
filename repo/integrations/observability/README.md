# Observability — Dynatrace-style, honestly scoped

Goal: show *where the data went, where it stopped, and why* — the way a
Dynatrace user would look at a service flow — without claiming we run
Dynatrace. This is an in-process implementation of the same concepts.

## Concepts implemented (`lib/observability.mjs`)

- **Traces & spans** — every API/MCP call is a trace; gateway, forecast
  engine, simulation, data-quality and external-API calls are child spans
  with service, operation, duration, status, attributes.
- **Request correlation** — `x-request-id` accepted/propagated, `x-trace-id`
  returned; structured JSON logs carry both ids.
- **Service map** — nodes/edges aggregated from spans with RED metrics
  (calls, error rate, p50/p95 latency).
- **Data lineage** — Bronze → Silver → Gold runs with row counts,
  quarantined rows and stage status: the "where did it stop?" view.
- **Incident simulation** — `latency_spike`, `error_burst`, `stalled_stage`
  produce a root-cause trace (e.g. Silver validation stalled because the POS
  feed is 42 min late vs a 15 min SLA).
- **Resilience** — retry with exponential backoff + circuit breaker on
  outbound calls, with warn-level logs per attempt.

## UI (`observability/ui.mjs`)

Pure string renderers the game can drop into its Data Room:
`renderObservabilityPanel(data)`, `renderServiceMapSvg`, `renderWaterfall`,
`renderLineage`, `renderLogs`, `renderKpis` + `OBS_CSS`.
Feed them the `GET /api/observability` payload. Dark, Dynatrace-like theme,
Lidl blue/yellow/red accents, mobile-safe.

## API surface

- `GET /api/observability` — status, service map, recent traces/logs, model card
- `POST /api/observability/incident` — `{type: "stalled_stage"}` demo incident

## Production mapping (what changes with real Dynatrace)

| Demo | Production |
|---|---|
| Hand-rolled spans in memory | OneAgent auto-instrumentation + OpenTelemetry SDK |
| Ring buffers (200 traces) | Grail storage, retention policies |
| Manual incident simulation | Davis AI root-cause analysis on real problems |
| Service map from local spans | Smartscape topology across hosts/processes/services |
| Log array | Log ingestion + log-to-trace correlation in Grail |

Roadmap: add an OTLP exporter so these exact spans can be shipped to
Dynatrace (or Grafana Tempo/Jaeger) without changing call sites.
