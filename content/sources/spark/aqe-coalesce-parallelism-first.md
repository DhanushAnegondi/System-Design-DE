---
id: spark--aqe-coalesce-parallelism-first
tool: spark
claim: "With parallelismFirst true, the default, coalescing ignores the 64MB advisory size and respects only the 1MB minimum size."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#coalescing-post-shuffle-partitions
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.adaptive.coalescePartitions.parallelismFirst true When true, Spark ignores the target size specified by spark.sql.adaptive.advisoryPartitionSizeInBytes (default 64MB) when coalescing contiguous shuffle partitions, and only respects the minimum partition size specified by spark.sql.adaptive.coalescePartitions.minPartitionSize (default 1MB), to maximize the parallelism."
answers: []
---
