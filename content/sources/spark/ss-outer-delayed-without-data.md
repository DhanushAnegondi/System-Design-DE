---
id: spark--ss-outer-delayed-without-data
tool: spark
claim: "Outer results can be delayed while an input receives no data."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-29
quote: "The outer NULL results will be generated with a delay that depends on the specified watermark delay and the time range condition. [...] if any of the two input streams being joined does not receive data for a while, the outer (both cases, left or right) output may get delayed."
answers: [C6]
---
