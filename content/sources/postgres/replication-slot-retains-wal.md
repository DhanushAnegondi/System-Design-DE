---
id: postgres--replication-slot-retains-wal
tool: postgres
claim: "A replication slot holds back WAL removal even when nothing is connected to it, which uses storage."
url: "https://www.postgresql.org/docs/current/logicaldecoding-explanation.html"
version: "current"
fetched: 2026-11-26
quote: "They will prevent removal of required resources even when there is no connection using them. This consumes storage"
answers: []
---
