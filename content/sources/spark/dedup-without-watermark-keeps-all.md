---
id: spark--dedup-without-watermark-keeps-all
tool: spark
claim: "Spark streaming deduplication without a watermark keeps data from all past records as state."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-27
quote: 'Since there are no bounds on when a duplicate record may arrive, the query stores the data from all the past records as state.'
answers: [P05]
---
