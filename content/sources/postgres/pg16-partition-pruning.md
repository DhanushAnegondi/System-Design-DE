---
id: postgres--pg16-partition-pruning
tool: postgres
claim: "The planner excludes a partition it can prove holds no row matching the WHERE clause."
url: "https://www.postgresql.org/docs/16/ddl-partitioning.html"
version: "16"
fetched: 2026-11-28
quote: "When the planner can prove this, it excludes (prunes) the partition from the query plan."
answers: [P25]
---
