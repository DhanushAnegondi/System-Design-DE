---
id: postgres--pg16-rls-default-all-rows
tool: postgres
claim: "Without policies, a role with the table privilege sees every row."
url: "https://www.postgresql.org/docs/16/ddl-rowsecurity.html"
version: "16"
fetched: 2026-11-28
quote: "By default, tables do not have any policies, so that if a user has access privileges to a table according to the SQL privilege system, all rows within it are equally available"
answers: [P23]
---
