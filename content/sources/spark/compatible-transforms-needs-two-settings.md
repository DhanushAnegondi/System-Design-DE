---
id: spark--compatible-transforms-needs-two-settings
tool: spark
claim: "The compatible-transform option needs v2 bucketing and pushing partition values enabled."
url: "https://spark.apache.org/docs/latest/sql-performance-tuning.html"
version: "4.3.0"
fetched: 2026-11-28
quote: "try to avoid shuffle if partition transforms are compatible but not identical. This config requires both spark.sql.sources.v2.bucketing.enabled and spark.sql.sources.v2.bucketing.pushPartValues.enabled to be true."
answers: [P25]
---
