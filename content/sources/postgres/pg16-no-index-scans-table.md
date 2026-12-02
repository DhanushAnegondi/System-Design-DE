---
id: postgres--pg16-no-index-scans-table
tool: postgres
claim: "Without preparation such as an index, finding matching rows means scanning the whole table."
url: https://www.postgresql.org/docs/16/indexes-intro.html
version: "PostgreSQL 16 documentation"
fetched: 2026-11-28
quote: 'With no advance preparation, the system would have to scan the entire test1 table, row by row, to find all matching entries.'
answers: [H2]
---
