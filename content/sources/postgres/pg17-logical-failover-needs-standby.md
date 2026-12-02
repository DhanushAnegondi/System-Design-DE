---
id: postgres--pg17-logical-failover-needs-standby
tool: postgres
claim: "A logical subscriber can keep replicating after the publisher goes down only if a physical standby corresponds to the publisher."
url: https://www.postgresql.org/docs/17/logical-replication-failover.html
version: "17"
fetched: 2026-11-30
quote: "there must be a physical standby corresponding to the publisher node"
checked: "https://www.postgresql.org/docs/17/logical-replication-failover.html"
answers: [G10]
---
