---
id: spark--aqe-broadcast-threshold-default
tool: spark
claim: "spark.sql.adaptive.autoBroadcastJoinThreshold has the same default value as spark.sql.autoBroadcastJoinThreshold and is used only by the adaptive framework."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#converting-sort-merge-join-to-broadcast-join
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.adaptive.autoBroadcastJoinThreshold (none) Configures the maximum size in bytes for a table that will be broadcast to all worker nodes when performing a join. By setting this value to -1, broadcasting can be disabled. The default value is the same as spark.sql.autoBroadcastJoinThreshold."
answers: []
---
