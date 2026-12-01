---
id: spark--append-final-after-watermark
tool: spark
claim: "In append mode a window's final result is written only after the watermark passes it."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-27
quote: "For example, the final counts of window 12:00 - 12:10 is appended to the Result Table only after the watermark is updated to 12:11."
answers: [P15]
---
