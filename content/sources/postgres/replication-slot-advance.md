---
id: postgres--replication-slot-advance
tool: postgres
claim: "pg_replication_slot_advance moves a slot's confirmed position forward, never backwards and never past the current insert location; the new position is persisted at the next checkpoint."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "Advances the current confirmed position of a replication slot named slot_name. The slot will not be moved backwards, and it will not be moved beyond the current insert location. Returns the name of the slot and the actual position that it was advanced to. The updated slot position information is written out at the next checkpoint if any advancing is done."
answers: []
---
