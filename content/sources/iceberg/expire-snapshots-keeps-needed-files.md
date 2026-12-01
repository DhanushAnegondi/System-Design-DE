---
id: iceberg--expire-snapshots-keeps-needed-files
tool: iceberg
claim: "The Spark expire_snapshots procedure removes older snapshots and files no longer needed, never files a non-expired snapshot still requires."
url: "https://iceberg.apache.org/docs/latest/spark-procedures/#expire_snapshots"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "can be used to remove older snapshots and their files which are no longer needed. [...] will never remove files which are still required by a non-expired snapshot."
answers: [IC-14]
---
