---
id: postgres--pg16-repeatable-read-first-updater
tool: postgres
claim: "The rollback happens when the other transaction commits a real update or delete of the same row, not a mere lock or a rollback."
url: "https://www.postgresql.org/docs/16/transaction-iso.html"
version: "16"
fetched: 2026-11-29
quote: "But if the first updater commits (and actually updated or deleted the row, not just locked it) then the repeatable read transaction will be rolled back"
answers: []
---
