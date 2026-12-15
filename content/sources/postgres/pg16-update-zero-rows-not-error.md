---
id: postgres--pg16-update-zero-rows-not-error
tool: postgres
claim: "In PostgreSQL 16, an UPDATE that modifies zero rows is not considered an error."
url: https://www.postgresql.org/docs/16/sql-update.html#SQL-UPDATE-OUTPUTS
version: "16"
fetched: 2026-12-14
quote: "If count is 0, no rows were updated by the query (this is not considered an error)."
answers: [P11]
---
