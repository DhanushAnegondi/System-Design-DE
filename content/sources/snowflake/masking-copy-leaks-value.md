---
id: snowflake--masking-copy-leaks-value
tool: snowflake
claim: "A role that sees unmasked values can copy them into a column that others can read."
url: "https://docs.snowflake.com/en/user-guide/security-column-intro"
version: "stable"
fetched: 2026-11-28
quote: "a role that views unmasked column data can insert unmasked data into another column, where any role with sufficient privileges on the table or view can see the value."
answers: [P23]
---
