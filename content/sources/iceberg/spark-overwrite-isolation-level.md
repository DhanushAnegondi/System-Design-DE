---
id: iceberg--spark-overwrite-isolation-level
tool: iceberg
claim: "The DataFrame overwrite option isolation-level is null by default, meaning no checks; serializable and snapshot check for conflicts in the destination partitions."
url: https://iceberg.apache.org/docs/latest/spark-configuration/#write-options
version: "latest (1.12.0)"
fetched: 2026-11-29
quote: "null => no checks (for idempotent writes), serializable => check for concurrent inserts or deletes in destination partitions, snapshot => checks for concurrent deletes in destination partitions."
answers: []
---
