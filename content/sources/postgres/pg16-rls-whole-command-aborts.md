---
id: postgres--pg16-rls-whole-command-aborts
tool: postgres
claim: "An UPDATE row that fails WITH CHECK aborts the whole command."
url: "https://www.postgresql.org/docs/16/sql-createpolicy.html"
version: "16"
fetched: 2026-11-28
quote: "Any rows whose updated values do not pass the WITH CHECK expression will cause an error, and the entire command will be aborted."
answers: [P23]
---
