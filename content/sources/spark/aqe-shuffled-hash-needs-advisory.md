---
id: spark--aqe-shuffled-hash-needs-advisory
tool: spark
claim: "The shuffled hash conversion switch is on by default and needs per-partition sizes within the threshold, with the advisory partition size not larger than it."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#converting-sort-merge-join-to-shuffled-hash-join
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.adaptive.convertSortMergeJoinToShuffledHashJoin.enabled true When true, Spark converts a sort-merge join to a shuffled hash join during adaptive execution when the build side's materialized per-partition sizes are all within spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold (which additionally requires spark.sql.adaptive.advisoryPartitionSizeInBytes to not be larger than it)."
answers: []
---
