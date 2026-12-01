---
id: postgres--pg16-rls-using-as-with-check
tool: postgres
claim: "For ALL and UPDATE policies without WITH CHECK, USING also checks new rows."
url: "https://www.postgresql.org/docs/16/sql-createpolicy.html"
version: "16"
fetched: 2026-11-28
quote: "if no WITH CHECK expression is defined, then the USING expression will be used both to determine which rows are visible (normal USING case) and which new rows will be allowed to be added"
answers: [P23]
---
