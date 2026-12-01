---
id: postgres--pg16-column-revoke-no-effect
tool: postgres
claim: "Revoking a column privilege does not reduce a table-level grant."
url: "https://www.postgresql.org/docs/16/sql-grant.html"
version: "16"
fetched: 2026-11-28
quote: "Granting the privilege at the table level and then revoking it for one column will not do what one might wish: the table-level grant is unaffected by a column-level operation."
answers: [P23]
---
