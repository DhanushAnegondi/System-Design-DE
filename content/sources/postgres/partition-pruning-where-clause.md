---
id: postgres--partition-pruning-where-clause
tool: postgres
claim: "Partition pruning excludes only partitions that cannot hold rows matching the WHERE clause."
url: https://www.postgresql.org/docs/16/ddl-partitioning.html#DDL-PARTITION-PRUNING
version: "16"
fetched: 2026-11-26
quote: "prove that the partition need not be scanned because it could not contain any rows meeting the query's WHERE clause."
answers: [M0]
---
