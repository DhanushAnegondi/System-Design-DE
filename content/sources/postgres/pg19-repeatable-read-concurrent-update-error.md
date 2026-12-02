---
id: postgres--pg19-repeatable-read-concurrent-update-error
tool: postgres
claim: "A Repeatable Read updater is rolled back if the first updater commits a change to the row."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "if the first updater commits (and actually updated or deleted the row, not just locked it) then the repeatable read transaction will be rolled back"
answers: []
---
