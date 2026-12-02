---
id: spark--shuffle-key-values-colocated
tool: spark
claim: "Values of one key may sit on several partitions or machines and must be brought together."
url: https://spark.apache.org/docs/latest/rdd-programming-guide.html
version: "latest"
fetched: 2026-11-27
quote: "not all values for a single key necessarily reside on the same partition, or even the same machine, but they must be co-located to compute the result."
answers: [P14]
---
