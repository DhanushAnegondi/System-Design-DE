---
id: postgres--pg16-truncate-access-exclusive
tool: postgres
claim: "TRUNCATE takes an ACCESS EXCLUSIVE lock, which blocks all other concurrent operations on the table."
url: https://www.postgresql.org/docs/16/sql-truncate.html
version: "16"
fetched: 2026-11-27
quote: "acquires an ACCESS EXCLUSIVE lock on each table it operates on, which blocks all other concurrent operations on the table."
answers: [P01]
---
