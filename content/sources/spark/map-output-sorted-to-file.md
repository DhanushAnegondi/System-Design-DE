---
id: spark--map-output-sorted-to-file
tool: spark
claim: "In a shuffle, map task results are sorted by target partition and written to a file."
url: https://spark.apache.org/docs/latest/rdd-programming-guide.html
version: "4.3.0"
fetched: 2026-11-29
quote: "results from individual map tasks are kept in memory until they can’t fit. Then, these are sorted based on the target partition and written to a single file. On the reduce side, tasks read the relevant sorted blocks."
answers: []
---
