---
id: spark--rocksdb-state-for-many-keys
tool: spark
claim: "With millions of keys in state, a Spark query may see long JVM garbage-collection pauses; a RocksDB state store is built in."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-27
quote: "As of Spark 3.2, we add a new built-in state store implementation, RocksDB state store provider. ... you want to maintain millions of keys in the state, then you may face issues related to large JVM garbage collection (GC) pauses"
answers: [P15]
---
