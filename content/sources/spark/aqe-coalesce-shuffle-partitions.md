---
id: spark--aqe-coalesce-shuffle-partitions
tool: spark
claim: "With AQE and coalescePartitions enabled, Spark merges contiguous shuffle partitions toward the advisory target size to avoid too many small tasks."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#coalescing-post-shuffle-partitions
version: "4.3.0"
fetched: 2026-11-26
quote: "When true and spark.sql.adaptive.enabled is true, Spark will coalesce contiguous shuffle partitions according to the target size (specified by spark.sql.adaptive.advisoryPartitionSizeInBytes), to avoid too many small tasks."
answers: []
---
