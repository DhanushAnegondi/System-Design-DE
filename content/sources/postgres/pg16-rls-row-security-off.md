---
id: postgres--pg16-rls-row-security-off
tool: postgres
claim: "With row_security off, a query that a policy would filter raises an error instead."
url: "https://www.postgresql.org/docs/16/ddl-rowsecurity.html"
version: "16"
fetched: 2026-11-28
quote: "This does not in itself bypass row security; what it does is throw an error if any query's results would get filtered by a policy."
answers: [P23]
---
