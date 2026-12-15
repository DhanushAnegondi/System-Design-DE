---
id: clickhouse--replicated-inserts-idempotent
tool: clickhouse
claim: "Replicated tables deduplicate a repeated block, whichever replica it was sent to."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/replication
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "It does not matter which replica INSERTs were sent to with identical data. INSERTs are idempotent."
answers: []
---
