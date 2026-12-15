---
id: spark--v2-bucketing-off-before-4-1
tool: spark
claim: "In Spark 4.0, spark.sql.sources.v2.bucketing.enabled, which lets a V2 source's partitioning remove the shuffle, is false by default."
url: "https://spark.apache.org/docs/4.0.1/sql-performance-tuning.html"
version: "4.0.1"
fetched: 2026-12-14
quote: "spark.sql.sources.v2.bucketing.enabled false When true, try to eliminate shuffle by using the partitioning reported by a compatible V2 data source."
answers: [P25]
---
