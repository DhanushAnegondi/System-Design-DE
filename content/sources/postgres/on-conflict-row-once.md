---
id: postgres--on-conflict-row-once
tool: postgres
claim: "One ON CONFLICT DO UPDATE command cannot change an existing row twice."
url: https://www.postgresql.org/docs/16/sql-insert.html#SQL-ON-CONFLICT
version: "16"
fetched: 2026-11-26
quote: "the command will not be allowed to affect any single existing row more than once; a cardinality violation error will be raised"
answers: [M2]
---
