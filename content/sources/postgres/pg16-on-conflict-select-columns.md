---
id: postgres--pg16-on-conflict-select-columns
tool: postgres
claim: "Every form of ON CONFLICT needs SELECT on the columns it reads, including the conflict target columns."
url: "https://www.postgresql.org/docs/16/sql-insert.html"
version: "16"
fetched: 2026-11-28
quote: "all forms of ON CONFLICT also require SELECT privilege on any column whose values are read. This includes any column mentioned in conflict_target"
answers: [P23]
---
