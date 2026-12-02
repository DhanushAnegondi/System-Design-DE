---
id: spark--files-max-partition-num-suggested
tool: spark
claim: "spark.sql.files.maxPartitionNum is a suggested maximum; when set and exceeded, Spark rescales file read partitions."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#tuning-partitions
version: "4.3.0"
fetched: 2026-11-28
quote: "If it is set, Spark will rescale each partition to make the number of partitions close to this value if the initial number of partitions exceeds this value."
answers: []
---
