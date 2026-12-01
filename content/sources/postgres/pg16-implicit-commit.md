---
id: postgres--pg16-implicit-commit
tool: postgres
claim: "Without BEGIN, each statement runs in its own transaction and commits only if it succeeds."
url: https://www.postgresql.org/docs/16/tutorial-transactions.html
version: "16"
fetched: 2026-11-29
quote: "If you do not issue a BEGIN command, then each individual statement has an implicit BEGIN and (if successful) COMMIT wrapped around it."
answers: [H4]
---
