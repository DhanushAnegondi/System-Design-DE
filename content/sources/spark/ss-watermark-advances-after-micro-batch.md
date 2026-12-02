---
id: spark--ss-watermark-advances-after-micro-batch
tool: spark
claim: "In the micro-batch engine the watermark advances at the end of a micro-batch and is used by the next."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-29
quote: "watermarks are advanced at the end of a micro-batch, and the next micro-batch uses the updated watermark to clean up state and output outer results."
answers: [C4, C6]
---
