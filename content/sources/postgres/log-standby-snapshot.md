---
id: postgres--log-standby-snapshot
tool: postgres
claim: "The background writer and the checkpointer log a snapshot of running transactions to the WAL; pg_log_standby_snapshot writes one at once."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "Take a snapshot of running transactions and write it to WAL, without having to wait for bgwriter or checkpointer to log one."
answers: []
---
