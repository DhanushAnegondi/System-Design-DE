---
id: postgres--logical-peek-not-consumed
tool: postgres
claim: "pg_logical_slot_peek_changes returns changes without consuming them: they are returned again on later calls; the binary variants return bytea."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "Behaves just like the pg_logical_slot_get_changes() function, except that changes are not consumed; that is, they will be returned again on future calls. ... Behaves just like the pg_logical_slot_peek_changes() function, except that changes are returned as bytea."
answers: []
---
