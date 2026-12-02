---
id: postgres--pg16-too-many-partitions
tool: postgres
claim: "Too many partitions can lengthen query planning and use more memory; too few can leave indexes large."
url: https://www.postgresql.org/docs/16/ddl-partitioning.html#DDL-PARTITIONING-DECLARATIVE-BEST-PRACTICES
version: "16"
fetched: 2026-11-27
quote: "Not having enough partitions may mean that indexes remain too large [...] Too many partitions can mean longer query planning times and higher memory consumption during both query planning and execution"
answers: [M7]
---
