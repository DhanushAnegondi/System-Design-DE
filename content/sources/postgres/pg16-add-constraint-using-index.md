---
id: postgres--pg16-add-constraint-using-index
tool: postgres
claim: "A unique constraint can be added from an index built with CREATE INDEX CONCURRENTLY, without blocking updates for a long time."
url: https://www.postgresql.org/docs/16/sql-altertable.html
version: "16"
fetched: 2026-12-14
quote: "Adding a constraint using an existing index can be helpful in situations where a new constraint needs to be added without blocking table updates for a long time."
answers: [P28]
---
