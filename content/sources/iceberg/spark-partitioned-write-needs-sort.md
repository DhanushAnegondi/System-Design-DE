---
id: iceberg--spark-partitioned-write-needs-sort
tool: iceberg
claim: "A partitioned Spark write needs rows sorted by partition per task; the fanout writer (fanout-enabled) removes that need."
url: "https://iceberg.apache.org/docs/latest/spark-structured-streaming/"
version: "latest (1.12.0)"
fetched: 2026-11-29
quote: "Iceberg requires sorting data by partition per task prior to writing the data. [...] enable fanout writer to eliminate the requirement. [...] fanout-enabled"
answers: []
---
