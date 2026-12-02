---
id: postgres--pg16-delete-for-concurrent-access
tool: postgres
claim: "PostgreSQL says to use DELETE instead of TRUNCATE when concurrent access to the table is required."
url: https://www.postgresql.org/docs/16/sql-truncate.html
version: "16"
fetched: 2026-11-27
quote: "If concurrent access to a table is required, then the DELETE command should be used instead."
answers: [P01]
---
