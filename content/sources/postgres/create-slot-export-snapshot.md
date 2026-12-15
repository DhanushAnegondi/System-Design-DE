---
id: postgres--create-slot-export-snapshot
tool: postgres
claim: "CREATE_REPLICATION_SLOT exports, by default, the snapshot taken when a logical slot is created, for other sessions to use."
url: https://www.postgresql.org/docs/19/protocol-replication.html
version: "19"
fetched: 2026-12-15
quote: "Decides what to do with the snapshot created during logical slot initialization. 'export', which is the default, will export the snapshot for use in other sessions. This option can't be used inside a transaction."
answers: []
---
