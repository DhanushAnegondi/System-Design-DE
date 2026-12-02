---
id: iceberg--spark-static-overwrite-columns-only
tool: iceberg
claim: "A static overwrite turns the PARTITION clause into a filter, and that clause can only name table columns, not hidden partitions."
url: "https://iceberg.apache.org/docs/latest/spark-writes/#overwrite-behavior"
version: "latest (1.12.0)"
fetched: 2026-11-28
quote: "Static overwrite mode determines which partitions to overwrite in a table by converting the PARTITION clause to a filter, but the PARTITION clause can only reference table columns."
answers: []
---
