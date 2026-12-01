---
id: snowflake--freshness-dmf-last-dml-or-column
tool: snowflake
claim: "Snowflake's FRESHNESS function measures from the largest value of a timestamp column when one is given, and from the last DML command on the table when none is."
url: https://docs.snowflake.com/en/sql-reference/functions/dmf_freshness
version: "unversioned (Snowflake documentation)"
fetched: 2026-11-27
quote: "the time period is calculated by comparing the current run of the function with the maximum value of a timestamp column. [...] When no column is specified, the time period is calculated by comparing the current run of the function with the last time a DML command acted on the table."
answers: [P30]
---
