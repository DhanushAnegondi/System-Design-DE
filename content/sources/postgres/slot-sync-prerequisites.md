---
id: postgres--slot-sync-prerequisites
tool: postgres
claim: "Slot synchronization needs a physical slot named by primary_slot_name on the standby, hot_standby_feedback on, and a dbname in primary_conninfo."
url: https://www.postgresql.org/docs/19/logicaldecoding-explanation.html
version: "19"
fetched: 2026-12-15
quote: "it is mandatory to have a physical replication slot between the primary and the standby (i.e., primary_slot_name should be configured on the standby), and hot_standby_feedback must be enabled on the standby. It is also necessary to specify a valid dbname in the primary_conninfo."
answers: []
---
