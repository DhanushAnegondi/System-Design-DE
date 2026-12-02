---
id: postgres--pg16-rls-on-conflict-update-errors
tool: postgres
claim: "ON CONFLICT DO UPDATE raises an error when the existing row fails the UPDATE policy."
url: "https://www.postgresql.org/docs/16/sql-createpolicy.html"
version: "16"
fetched: 2026-11-28
quote: "unlike a standalone UPDATE command, if the existing row does not pass the USING expressions, an error will be thrown"
answers: [P23]
---
