---
id: postgres--now-is-transaction-start
tool: postgres
claim: "CURRENT_TIMESTAMP and now() are equivalent to transaction_timestamp()."
url: https://www.postgresql.org/docs/19/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT
version: "19"
fetched: 2026-11-25
quote: "transaction_timestamp() is equivalent to CURRENT_TIMESTAMP, but is named to clearly reflect what it returns."
answers: [PG-02]
---
