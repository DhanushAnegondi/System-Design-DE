---
id: iceberg--compaction-commit-validation
tool: iceberg
claim: "A compaction commit is safe only if its source files are still in the table; otherwise it must fail."
url: https://iceberg.apache.org/docs/latest/reliability/
version: "latest (1.12.0)"
fetched: 2026-11-28
quote: "This is safe to commit as long as the table still contains both file_a.avro and file_b.avro. If either file was deleted by a conflicting commit, then the operation must fail."
answers: []
---
