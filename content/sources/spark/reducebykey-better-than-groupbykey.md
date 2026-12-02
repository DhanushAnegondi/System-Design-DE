---
id: spark--reducebykey-better-than-groupbykey
tool: spark
claim: "For a sum or average per key, reduceByKey or aggregateByKey performs much better than groupByKey."
url: https://spark.apache.org/docs/latest/rdd-programming-guide.html
version: "latest"
fetched: 2026-11-27
quote: "If you are grouping in order to perform an aggregation (such as a sum or average) over each key, using reduceByKey or aggregateByKey will yield much better performance."
answers: [P14]
---
