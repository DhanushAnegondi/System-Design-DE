---
id: spark--ss-watermark-state-until
tool: spark
claim: "Spark keeps a window's state until the largest event time seen minus the threshold passes the window end."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-29
quote: "the engine will maintain state and allow late data to update the state until (max event time seen by the engine - late threshold > T)."
answers: [C4]
---
