---
id: spark--aqe-skew-factor-default
tool: spark
claim: "spark.sql.adaptive.skewJoin.skewedPartitionFactor is 5.0 by default; the partition must also pass the byte threshold."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#optimizing-skew-join
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.adaptive.skewJoin.skewedPartitionFactor 5.0 A partition is considered as skewed if its size is larger than this factor multiplying the median partition size and also larger than spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes."
answers: []
---
