---
id: snowflake--copy-load-status-prevents-reload
tool: snowflake
claim: "COPY uses load metadata to prevent reloading a file within 64 days."
url: https://docs.snowflake.com/en/user-guide/data-load-considerations-load
version: "latest"
fetched: 2026-11-30
quote: "If the LAST_MODIFIED date for a staged data file is less than or equal to 64 days, the COPY command can determine its load status for a given table and prevent reloading (and data duplication)."
answers: []
---
