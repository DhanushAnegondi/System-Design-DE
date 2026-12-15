---
id: postgres--failover-slot-sync
tool: postgres
claim: "Slots on the primary are synced to a hot standby when created with failover on and when sync_replication_slots is on at the standby."
url: https://www.postgresql.org/docs/19/logicaldecoding-explanation.html
version: "19"
fetched: 2026-12-15
quote: "The logical replication slots on the primary can be synchronized to the hot standby by using the failover parameter of pg_create_logical_replication_slot, or by using the failover option of CREATE SUBSCRIPTION during slot creation. Additionally, enabling sync_replication_slots on the standby is required."
answers: []
---
