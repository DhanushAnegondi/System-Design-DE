---
id: iceberg--spark-merge-one-source-row
tool: iceberg
claim: "An Iceberg MERGE INTO fails if two source rows update the same target row."
url: https://iceberg.apache.org/docs/latest/spark-writes/#merge-into
version: "latest (1.12.0)"
fetched: 2026-11-26
quote: "Only one record in the source data can update any given row of the target table, or else an error will be thrown."
answers: []
---
