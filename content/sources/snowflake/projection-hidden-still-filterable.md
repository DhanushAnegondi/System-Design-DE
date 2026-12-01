---
id: snowflake--projection-hidden-still-filterable
tool: snowflake
claim: "A column hidden by a projection policy can still be used in filters, which can disclose it."
url: "https://docs.snowflake.com/en/user-guide/projection-policies"
version: "stable"
fetched: 2026-11-28
quote: "columns that are hidden by projection policies can still be used in inner queries or in WHERE clauses, which can disclose information about a given field."
answers: [P23]
---
