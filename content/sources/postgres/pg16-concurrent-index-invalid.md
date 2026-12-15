---
id: postgres--pg16-concurrent-index-invalid
tool: postgres
claim: "A concurrent unique index build that meets a duplicate fails and leaves an invalid index behind."
url: https://www.postgresql.org/docs/16/sql-createindex.html
version: "16"
fetched: 2026-12-14
quote: "If a problem arises while scanning the table, such as a deadlock or a uniqueness violation in a unique index, the CREATE INDEX command will fail but leave behind"
answers: [P28]
---
