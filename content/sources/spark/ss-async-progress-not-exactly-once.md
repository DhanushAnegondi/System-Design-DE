---
id: spark--ss-async-progress-not-exactly-once
tool: spark
claim: "Asynchronous progress tracking does not support exactly-once end-to-end processing."
url: https://spark.apache.org/docs/latest/streaming/performance-tips.html
version: "4.3.0"
fetched: 2026-11-29
quote: "Exactly once end-to-end processing will not be supported with this asynchronous progress tracking because offset ranges for batch can be changed in case of failure."
answers: []
---
