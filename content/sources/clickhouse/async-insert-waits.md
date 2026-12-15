---
id: clickhouse--async-insert-waits
tool: clickhouse
claim: "With wait_for_async_insert on, the client waits until its data is flushed."
url: https://clickhouse.com/docs/reference/settings/session-settings/async-insert
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "If true, data from INSERT query is stored in queue and later flushed to table in background. If wait_for_async_insert is false, INSERT query is processed almost instantly, otherwise client will wait until data will be flushed to table"
answers: []
---
