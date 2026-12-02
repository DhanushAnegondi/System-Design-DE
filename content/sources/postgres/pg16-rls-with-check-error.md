---
id: postgres--pg16-rls-with-check-error
tool: postgres
claim: "WITH CHECK false or null on a new row raises an error."
url: "https://www.postgresql.org/docs/16/sql-createpolicy.html"
version: "16"
fetched: 2026-11-28
quote: "When a WITH CHECK expression returns true for a row then that row is inserted or updated, while if false or null is returned then an error occurs."
answers: [P23]
---
