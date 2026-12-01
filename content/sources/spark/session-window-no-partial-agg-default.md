---
id: spark--session-window-no-partial-agg-default
tool: spark
claim: "Spark does not partially aggregate session windows by default; with many rows of one group key in a local partition, doing so can still help despite the extra sort."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-27
quote: "By default, Spark does not perform partial aggregation for session window aggregation, since it requires additional sort in local partitions before grouping. ... doing partial aggregation can still increase the performance significantly despite additional sort."
answers: [P15]
---
