---
id: iceberg--concurrent-writer-retries
tool: iceberg
claim: "A writer that loses the atomic swap retries with a new metadata tree on the new table state."
url: "https://iceberg.apache.org/docs/latest/reliability/#concurrent-write-operations"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "If the atomic swap fails because another writer has committed, the failed writer retries by writing a new metadata tree based on the new current table state."
answers: [IC-15, IC-10]
---
