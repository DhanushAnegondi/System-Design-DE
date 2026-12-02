---
id: postgres--replication-slot-lsn-columns
tool: postgres
claim: "pg_replication_slots reports restart_lsn, the oldest WAL the slot's consumer might still require, and confirmed_flush_lsn, the position up to which a logical slot's consumer has confirmed receiving data."
url: "https://www.postgresql.org/docs/19/view-pg-replication-slots.html"
version: "19"
fetched: 2026-11-26
quote: "The address (LSN) of oldest WAL which still might be required by the consumer of this slot ... The address (LSN) up to which the logical slot's consumer has confirmed receiving data."
answers: []
---
