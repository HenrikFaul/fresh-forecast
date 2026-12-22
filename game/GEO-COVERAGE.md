# FF-223: synthetic store catchment overlap

Forecast → Stores and shopping patterns → Where do catchments overlap? A 5×3 invented grid of 200 m cells compares any two of the four demo stores. The fictional local coordinate system is measured in metres and cannot be mapped to Budapest addresses. This model is **not** joined to receipts, visitor counts or age cohorts.

- **Straight line:** Euclidean distance from each store to a cell centre; include distances up to the inclusive radius of 80 m/min × the selected time budget. This is a geometric benchmark, not pedestrian accessibility.
- **Walk:** shortest path on a fixed undirected graph with positive edge times, with optional closure of the C08–C09 link. The disconnected C05 is explicitly unreachable; C15 has no route data and is unknown. A store's own cell is a valid zero travel time. The coloured raster shows cell-centre membership, not vector isochrone boundaries.
- **Overlap:** a shared cell counts once in the union. Known/total counts refer to grid cells, not people. The plain list conveys all map results without colour or graphics. JSON includes the separate source version, thresholds, graph actually used, row-level results, and measurement status `NOT_MEASURED`.
- **Default example:** 5 minutes, FF-07 vs FF-12, 3 shared and 10 unique reached across 14 assessable cells, with one unknown. Close the link: 0 shared, 9 unique. Change to a 400 m radius: 5 shared across 15 assessable cells. The differences expose assumptions; they do not prove spillover or a causal change in traffic.

No external data, real map, real-store measurement, routing service, measured exposure, or recommendation to target shoppers. External licencing/provenance, independent validation, and defensible aggregation remain out of scope.
