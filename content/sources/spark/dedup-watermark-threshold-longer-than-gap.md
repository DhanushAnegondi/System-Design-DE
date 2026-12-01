---
id: spark--dedup-watermark-threshold-longer-than-gap
tool: spark
claim: "For dropDuplicatesWithinWatermark, Spark advises a watermark delay longer than the largest timestamp difference among duplicates."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-27
quote: 'Users are encouraged to set the delay threshold of watermark longer than max timestamp differences among duplicated events.'
answers: [P05]
---
