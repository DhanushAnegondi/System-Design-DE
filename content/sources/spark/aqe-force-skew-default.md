---
id: spark--aqe-force-skew-default
tool: spark
claim: "spark.sql.adaptive.forceOptimizeSkewedJoin is false by default; true applies the skew rule even if it adds a shuffle."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#optimizing-skew-join
version: "4.3.0"
fetched: 2026-11-28
quote: "spark.sql.adaptive.forceOptimizeSkewedJoin false When true, force enable OptimizeSkewedJoin, which is an adaptive rule to optimize skewed joins to avoid straggler tasks, even if it introduces extra shuffle."
answers: []
---
