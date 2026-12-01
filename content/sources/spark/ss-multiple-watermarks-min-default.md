---
id: spark--ss-multiple-watermarks-min-default
tool: spark
claim: "With several inputs Spark's global watermark is the minimum by default."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-29
quote: "By default, the minimum is chosen as the global watermark because it ensures that no data is accidentally dropped as too late if one of the streams falls behind the others"
answers: [C4, C6]
---
