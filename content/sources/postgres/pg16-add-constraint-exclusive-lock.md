---
id: postgres--pg16-add-constraint-exclusive-lock
tool: postgres
claim: "Most forms of ADD table_constraint need an ACCESS EXCLUSIVE lock."
url: https://www.postgresql.org/docs/16/sql-altertable.html
version: "PostgreSQL 16"
fetched: 2026-11-28
quote: "Although most forms of ADD table_constraint require an ACCESS EXCLUSIVE lock, ADD FOREIGN KEY requires only a SHARE ROW EXCLUSIVE lock."
answers: []
---
