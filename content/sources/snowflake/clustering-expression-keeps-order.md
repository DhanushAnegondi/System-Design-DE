---
id: snowflake--clustering-expression-keeps-order
tool: snowflake
claim: "An expression used to lower cardinality should keep the column's ordering so pruning still works."
url: https://docs.snowflake.com/en/user-guide/tables-clustering-keys
version: "stable"
fetched: 2026-11-28
quote: "The expression should preserve the original ordering of the column so that the minimum and maximum values in each partition still enable pruning."
answers: [E4]
---
