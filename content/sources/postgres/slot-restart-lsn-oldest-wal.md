---
id: postgres--slot-restart-lsn-oldest-wal
tool: postgres
claim: "In pg_replication_slots, restart_lsn is the oldest WAL the slot's consumer may still need; checkpoints keep it unless it falls more than max_slot_wal_keep_size behind the current LSN."
url: https://www.postgresql.org/docs/19/view-pg-replication-slots.html
version: "19"
fetched: 2026-12-14
quote: "The address (LSN) of oldest WAL which still might be required by the consumer of this slot and thus won't be automatically removed during checkpoints unless this LSN gets behind more than max_slot_wal_keep_size from the current LSN."
answers: []
---
