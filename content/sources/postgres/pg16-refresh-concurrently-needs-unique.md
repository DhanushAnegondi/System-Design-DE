---
id: postgres--pg16-refresh-concurrently-needs-unique
tool: postgres
claim: "CONCURRENTLY needs a unique index on plain columns, with no expression or WHERE, and a populated view."
url: https://www.postgresql.org/docs/16/sql-refreshmaterializedview.html
version: "PostgreSQL 16"
fetched: 2026-11-28
quote: "This option is only allowed if there is at least one UNIQUE index on the materialized view which uses only column names and includes all rows; that is, it must not be an expression index or include a WHERE clause. This option may not be used when the materialized view is not already populated"
answers: []
---
