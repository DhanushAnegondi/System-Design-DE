---
id: postgres--max-slot-wal-keep-size-removal
tool: postgres
claim: "When a slot's restart_lsn falls behind the current LSN by more than max_slot_wal_keep_size, the required WAL can be removed and the slot's consumer may not be able to continue."
url: https://www.postgresql.org/docs/19/runtime-config-replication.html
version: "19"
fetched: 2026-12-14
quote: "Otherwise, if restart_lsn of a replication slot falls behind the current LSN by more than the given size, the standby using the slot may no longer be able to continue replication due to removal of required WAL files."
answers: []
---
