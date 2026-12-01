---
id: postgres--pg16-merge-one-source-row
tool: postgres
claim: "If a target row joins to more than one source row, a later attempt to modify it errors."
url: "https://www.postgresql.org/docs/16/sql-merge.html"
version: "16"
fetched: 2026-11-27
quote: "If it does, then only one of the candidate change rows will be used to modify the target row; later attempts to modify the row will cause an error."
answers: []
---
