---
id: postgres--pg16-rls-on-conflict-needs-select
tool: postgres
claim: "ON CONFLICT with an arbiter needs SELECT, and proposed rows are checked against SELECT policies."
url: "https://www.postgresql.org/docs/16/sql-createpolicy.html"
version: "16"
fetched: 2026-11-28
quote: "or an ON CONFLICT DO NOTHING clause with an arbiter index or constraint specification, then SELECT permissions are required on the relation, and the rows proposed for insertion are checked using the relation's SELECT policies."
answers: [P23]
---
