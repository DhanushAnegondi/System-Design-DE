---
id: iceberg--write-distribution-hash-by-partition
tool: iceberg
claim: "Under hash write distribution, Spark places each row in a task by the hash of its partition value."
url: "https://iceberg.apache.org/docs/latest/spark-writes/#writing-distribution-modes"
version: "latest (1.12.0)"
fetched: 2026-12-14
quote: "Practically, this means that each row is hashed based on the row's partition value and then placed in a corresponding Spark task based upon that value."
answers: []
---
