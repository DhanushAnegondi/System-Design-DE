---
id: postgres--pg17-slot-sync-async-confirm
tool: postgres
claim: "Slot synchronization to the standby is asynchronous, so confirm the slots are synced before a failover."
url: https://www.postgresql.org/docs/17/logical-replication-failover.html
version: "17"
fetched: 2026-11-30
quote: "Because the slot synchronization logic copies asynchronously, it is necessary to confirm that replication slots have been synced to the standby server before the failover happens."
checked: "https://www.postgresql.org/docs/17/logical-replication-failover.html"
answers: [G10]
---
