---
id: clickhouse--ttl-only-drop-parts
tool: clickhouse
claim: "A part holding expired and unexpired rows is rewritten again and again; ttl_only_drop_parts drops it once all its rows have expired."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "A part whose rows expire one after another is rewritten every merge_with_ttl_timeout while it has both expired and unexpired rows. To avoid that, ttl_only_drop_parts drops a part once all its rows have expired"
answers: []
---
