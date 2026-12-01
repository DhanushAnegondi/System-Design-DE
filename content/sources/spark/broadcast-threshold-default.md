---
id: spark--broadcast-threshold-default
tool: spark
claim: "spark.sql.autoBroadcastJoinThreshold, 10 MB by default, is the maximum size of a table that is broadcast to all worker nodes for a join; -1 disables it."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#automatically-broadcasting-joins
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.autoBroadcastJoinThreshold 10485760 (10 MB) Configures the maximum size in bytes for a table that will be broadcast to all worker nodes when performing a join. By setting this value to -1, broadcasting can be disabled."
answers: []
---
