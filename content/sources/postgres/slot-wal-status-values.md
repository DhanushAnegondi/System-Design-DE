---
id: postgres--slot-wal-status-values
tool: postgres
claim: "wal_status is reserved, extended, unreserved (some required files will be removed at the next checkpoint) or lost (the slot is no longer usable)."
url: https://www.postgresql.org/docs/19/view-pg-replication-slots.html
version: "19"
fetched: 2026-12-14
quote: "unreserved means that the slot no longer retains the required WAL files and some of them are to be removed at the next checkpoint. ... lost means that this slot is no longer usable."
answers: []
---
