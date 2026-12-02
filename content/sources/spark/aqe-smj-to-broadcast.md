---
id: spark--aqe-smj-to-broadcast
tool: spark
claim: "AQE converts a sort-merge join to a broadcast hash join when a side's runtime statistics are under the adaptive threshold; it is less efficient than planning the broadcast first."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#converting-sort-merge-join-to-broadcast-join
version: "4.3.0"
fetched: 2026-11-28
quote: "AQE converts sort-merge join to broadcast hash join when the runtime statistics of any join side are smaller than the adaptive broadcast hash join threshold. This is not as efficient as planning a broadcast hash join in the first place"
answers: []
---
