---
id: spark--join-hint-priority
tool: spark
claim: "With different hints on the two sides, Spark prioritizes BROADCAST, then MERGE, then SHUFFLE_HASH, then SHUFFLE_REPLICATE_NL."
url: https://spark.apache.org/docs/latest/sql-performance-tuning.html#join-strategy-hints
version: "4.3.0"
fetched: 2026-11-28
quote: "Spark prioritizes the BROADCAST hint over the MERGE hint over the SHUFFLE_HASH hint over the SHUFFLE_REPLICATE_NL hint."
answers: []
---
