---
id: postgres--pg16-aborted-state
tool: postgres
claim: "A transaction block put in aborted state by an error must be rolled back, fully or to a savepoint."
url: https://www.postgresql.org/docs/16/tutorial-transactions.html
version: "16"
fetched: 2026-11-27
quote: "is the only way to regain control of a transaction block that was put in aborted state by the system due to an error, short of rolling it back completely and starting again."
answers: [P10]
---
