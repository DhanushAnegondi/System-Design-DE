---
id: spark--aqe-skewed-partition-definition
tool: spark
claim: "Spark AQE calls a partition skewed when it is over factor 5.0 times the median size and over 256MB."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html
version: "4.x latest"
fetched: 2026-11-28
quote: "A partition is considered as skewed if its size is larger than this factor multiplying the median partition size and also larger than spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes."
answers: []
---
