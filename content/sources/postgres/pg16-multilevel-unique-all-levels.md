---
id: postgres--pg16-multilevel-unique-all-levels
tool: postgres
claim: "A unique constraint on a multilevel partitioned table includes the partition key columns of every level."
url: "https://www.postgresql.org/docs/16/sql-createtable.html"
version: "16"
fetched: 2026-11-28
quote: "all the columns in the partition key of the target partitioned table, as well as those of all its descendant partitioned tables, must be included in the constraint definition."
answers: [P25]
---
