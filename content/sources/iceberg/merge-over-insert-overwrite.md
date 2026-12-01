---
id: iceberg--merge-over-insert-overwrite
tool: iceberg
claim: "Iceberg recommends MERGE INTO over INSERT OVERWRITE, partly because a partitioning change can alter what a dynamic overwrite replaces."
url: https://iceberg.apache.org/docs/latest/spark-writes/#insert-overwrite
version: "latest (1.12.0)"
fetched: 2026-11-28
quote: "MERGE INTO is recommended instead of INSERT OVERWRITE because Iceberg can replace only the affected data files"
answers: []
---
