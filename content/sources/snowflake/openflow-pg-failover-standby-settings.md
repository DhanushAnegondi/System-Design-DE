---
id: snowflake--openflow-pg-failover-standby-settings
tool: snowflake
claim: "Each failover-candidate standby needs wal_level logical, sync_replication_slots on, hot_standby_feedback on, dbname in primary_conninfo and a primary_slot_name listed in synchronized_standby_slots."
url: https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/failover
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "On each failover-candidate standby, set the following [...] wal_level = logical (already required on the primary) [...] sync_replication_slots = on [...] hot_standby_feedback = on [...] primary_conninfo must include dbname=<database> [...] primary_slot_name must reference a physical slot listed in synchronized_standby_slots on the primary."
checked: "https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/failover"
answers: [G10]
---
