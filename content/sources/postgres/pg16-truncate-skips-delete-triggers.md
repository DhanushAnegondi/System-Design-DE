---
id: postgres--pg16-truncate-skips-delete-triggers
tool: postgres
claim: "TRUNCATE fires no ON DELETE triggers but does fire ON TRUNCATE triggers."
url: https://www.postgresql.org/docs/16/sql-truncate.html
version: "PostgreSQL 16"
fetched: 2026-11-28
quote: "TRUNCATE will not fire any ON DELETE triggers that might exist for the tables. But it will fire ON TRUNCATE triggers."
answers: []
---
