---
id: spark--aqe-smj-to-shuffled-hash
tool: spark
claim: "AQE converts a sort-merge join to a shuffled hash join when all post-shuffle partitions are under maxShuffledHashJoinLocalMapThreshold."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#converting-sort-merge-join-to-shuffled-hash-join
version: "4.3.0"
fetched: 2026-11-28
quote: "AQE converts sort-merge join to shuffled hash join when all post shuffle partitions are smaller than the threshold configured in spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold."
answers: []
---
