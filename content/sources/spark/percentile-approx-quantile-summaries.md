---
id: spark--percentile-approx-quantile-summaries
tool: spark
claim: "In Spark 4.3.0, approx_percentile and percentile_approx keep a QuantileSummaries (Greenwald-Khanna style) digest, the structure behind approxQuantile."
url: https://github.com/apache/spark/blob/v4.3.0/sql/catalyst/src/main/scala/org/apache/spark/sql/catalyst/expressions/aggregate/ApproximatePercentile.scala
version: "4.3.0"
fetched: 2026-12-15
quote: "with limited memory. PercentileDigest is backed by [[QuantileSummaries]]."
answers: []
---
