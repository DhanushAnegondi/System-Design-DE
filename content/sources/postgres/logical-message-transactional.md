---
id: postgres--logical-message-transactional
tool: postgres
claim: "pg_logical_emit_message with transactional false writes the message at once, and it is decoded on its own, outside any transaction."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "The transactional parameter specifies if the message should be part of the current transaction, or if it should be written immediately and decoded as soon as the logical decoder reads the record."
answers: []
---
