---
id: postgres--pg16-detach-concurrently-limits
tool: postgres
claim: "DETACH CONCURRENTLY cannot run in a transaction block and is not allowed with a default partition."
url: "https://www.postgresql.org/docs/16/sql-altertable.html"
version: "16"
fetched: 2026-11-28
quote: "CONCURRENTLY cannot be run in a transaction block and is not allowed if the partitioned table contains a default partition."
answers: [P25]
---
