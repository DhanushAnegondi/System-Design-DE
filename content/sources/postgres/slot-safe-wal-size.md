---
id: postgres--slot-safe-wal-size
tool: postgres
claim: "safe_wal_size is the number of bytes that can still be written to WAL before the slot is in danger of being lost; it is NULL when max_slot_wal_keep_size is -1."
url: https://www.postgresql.org/docs/19/view-pg-replication-slots.html
version: "19"
fetched: 2026-12-14
quote: "The number of bytes that can be written to WAL such that this slot is not in danger of getting in state \"lost\". It is NULL for lost slots, as well as if max_slot_wal_keep_size is -1."
answers: []
---
