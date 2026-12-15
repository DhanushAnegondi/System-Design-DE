---
id: duckdb--asof-left-join-keeps-unmatched
tool: duckdb
claim: "An ASOF LEFT JOIN returns NULLs instead of dropping a left row that has no earlier match."
url: https://duckdb.org/docs/2.0/guides/sql_features/asof_join.html
version: "2.0"
fetched: 2026-12-14
quote: "this will produce NULL prices and values instead of dropping left side rows when there is no ticker or the time is before the prices begin."
answers: []
---
