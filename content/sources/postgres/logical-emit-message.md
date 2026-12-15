---
id: postgres--logical-emit-message
tool: postgres
claim: "pg_logical_emit_message writes a message to the WAL for logical decoding plugins, either as part of the current transaction or at once."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "Emits a logical decoding message. This can be used to pass generic messages to logical decoding plugins through WAL. The transactional parameter specifies if the message should be part of the current transaction, or if it should be written immediately and decoded as soon as the logical decoder reads the record."
answers: []
---
