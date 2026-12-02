---
id: spark--compatible-transforms-off-by-default
tool: spark
claim: "Avoiding the shuffle for compatible but not identical partition transforms is off by default."
url: "https://spark.apache.org/docs/latest/sql-performance-tuning.html"
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.sources.v2.bucketing.allowCompatibleTransforms.enabled false When enabled, try to avoid shuffle if partition transforms are compatible but not identical."
answers: [P25]
---
