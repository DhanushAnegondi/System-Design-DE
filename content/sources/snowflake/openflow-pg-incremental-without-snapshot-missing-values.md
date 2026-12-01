---
id: snowflake--openflow-pg-incremental-without-snapshot-missing-values
tool: snowflake
claim: "Without a snapshot, an update to a row inserted before replication started gives missing values in some column types."
url: https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/about
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "if a row was inserted before incremental replication started, any subsequent update to that row will produce a destination row with missing values in VARCHAR, VARIANT, BINARY, and ARRAY columns."
checked: "https://docs.snowflake.com/en/user-guide/data-integration/openflow/connectors/postgres/about"
answers: [G10]
---
