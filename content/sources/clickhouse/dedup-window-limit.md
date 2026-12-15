---
id: clickhouse--dedup-window-limit
tool: clickhouse
claim: "A retry is not recognised once more inserts than the window have happened in between."
url: https://clickhouse.com/docs/guides/developer/deduplicating-inserts-on-retries
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "If more than *_deduplication_window other insert operations occur during the retry sequence, deduplication may not work as intended."
answers: []
---
