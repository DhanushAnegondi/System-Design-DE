---
id: snowflake--openflow-pg-resnapshot-wait-queues-duplicates
tool: snowflake
claim: "A change still queued when a table is re-added merges after the append-only re-snapshot and can leave duplicate rows."
url: https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/maintenance
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "When you re-add a table, the connector loads the new snapshot in append-only mode, so any leftover change event that merges into the table after the re-snapshot might create duplicate rows in the destination table."
checked: "https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/maintenance"
answers: [G10]
---
