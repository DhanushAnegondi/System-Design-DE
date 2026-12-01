---
id: spark--files-max-partition-bytes
tool: spark
claim: "spark.sql.files.maxPartitionBytes, 128 MB by default, caps the bytes packed into one partition when reading file-based sources."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#tuning-partitions
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.files.maxPartitionBytes 134217728 (128 MB) The maximum number of bytes to pack into a single partition when reading files. This configuration is effective only when using file-based sources such as Parquet, JSON and ORC."
answers: []
---
