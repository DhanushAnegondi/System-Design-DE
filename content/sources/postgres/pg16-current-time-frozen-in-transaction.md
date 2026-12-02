---
id: postgres--pg16-current-time-frozen-in-transaction
tool: postgres
claim: "CURRENT_TIMESTAMP returns the start time of the current transaction, so its value does not change during the transaction."
url: https://www.postgresql.org/docs/16/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT
version: "16"
fetched: 2026-11-27
quote: "Since these functions return the start time of the current transaction, their values do not change during the transaction."
answers: [P01]
---
