---
id: snowflake--openflow-pg-add-column-null
tool: snowflake
claim: "After an added source column, existing destination rows are not backfilled and hold NULL."
url: https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/about#schema-changes
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "Existing rows aren't backfilled; the new column is NULL for rows that existed before the change."
checked: "https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/about"
answers: [F3]
---
