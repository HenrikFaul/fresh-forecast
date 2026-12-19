# Fresh Forecast MCP provider

We are an **MCP provider**: any Model Context Protocol client can call the
Fresh Forecast retail models as tools and read the catalogue/model card/
architecture as resources.

- Transport: **stdio**, newline-delimited JSON-RPC 2.0
- Methods: `initialize`, `ping`, `tools/list`, `tools/call`,
  `resources/list`, `resources/read`, `prompts/list`
- Zero dependencies — `node server.mjs` just works (Node ≥ 18)
- stdout is the protocol channel; logs go to stderr

## Tools

| Tool | What it does |
|---|---|
| `list_products` | 12-SKU catalogue, optional department filter |
| `forecast_demand` | Demand forecast + 80% interval + backtest MAPE |
| `simulate_day` | One trading day: revenue, margin, availability, waste |
| `evaluate_ab_test` | Two-proportion z-test with verdict |
| `check_data_quality` | Bronze→Silver checks on sales records |
| `get_observability_status` | Traces/service map/lineage; optional live weather+holiday+FX signals |

## Resources

- `fresh-forecast://catalog/products`
- `fresh-forecast://model-card`
- `fresh-forecast://architecture`

## Client configuration

Claude Desktop (`claude_desktop_config.json`), Cursor, VS Code and MCP
Inspector all use the same shape — adjust the absolute path:

```json
{
  "mcpServers": {
    "fresh-forecast": {
      "command": "node",
      "args": ["/absolute/path/to/repo/integrations/mcp-server/server.mjs"]
    }
  }
}
```

Then ask the client e.g.: *"Use fresh-forecast to forecast water demand for a
34°C Friday with a 20% discount, then simulate that day and evaluate this A/B
test: 4200/1344 vs 4150/1458."*

## Smoke test

```bash
node ../tests/mcp-smoke.mjs
# initialize -> tools/list (6) -> forecast_demand -> evaluate_ab_test -> resources/read
```

## Implementation note (honest scope)

This is a hand-rolled, dependency-free implementation of the MCP stdio
surface the demo needs — not the official `@modelcontextprotocol/sdk`.
Tool/resource contracts are SDK-shaped, so migrating is a transport-only
change: wrap `callTool`/`readResource` equivalents in `McpServer` +
`StdioServerTransport`. Roadmap also includes a Streamable HTTP endpoint so
the provider can be hosted next to the REST API.
