---
id: postgres--pg16-async-failover-data-loss
tool: postgres
claim: "With default asynchronous streaming replication, committed transactions can be lost if the primary crashes."
url: https://www.postgresql.org/docs/16/warm-standby.html
version: "PostgreSQL 16 documentation"
fetched: 2026-11-28
quote: 'If the primary server crashes then some transactions that were committed may not have been replicated to the standby server, causing data loss.'
answers: [H1]
---
