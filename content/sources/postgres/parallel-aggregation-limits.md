---
id: postgres--parallel-aggregation-limits
tool: postgres
claim: "PostgreSQL parallel aggregation does not support aggregates with DISTINCT or ORDER BY."
url: https://www.postgresql.org/docs/16/parallel-plans.html
version: "16"
fetched: 2026-11-27
quote: "Parallel aggregation is not supported if any aggregate function call contains DISTINCT or ORDER BY clause"
answers: [P14]
---
