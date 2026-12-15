---
id: duckdb--asof-join-any-inequality
tool: duckdb
claim: "A DuckDB ASOF join needs one inequality on the ordering field, which may be >=, >, <= or <; the other conditions must be equalities."
url: https://duckdb.org/docs/2.0/sql/query_syntax/from.html
version: "2.0"
fetched: 2026-12-14
quote: "The ASOF join requires at least one inequality condition on the ordering field. The inequality can be any inequality condition (>=, >, <=, <) on any data type, but the most common form is >= on a temporal type. Any other conditions must be equalities (or NOT DISTINCT)."
answers: []
---
