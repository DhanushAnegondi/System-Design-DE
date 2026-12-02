---
id: snowflake--retry-advanced-branching
tool: snowflake
claim: "With advanced branching, a retry starts with the failed tasks that have no failed ancestors and successor conditions are reevaluated."
url: https://docs.snowflake.com/en/user-guide/tasks-graphs
version: "stable"
fetched: 2026-11-27
quote: "Snowflake initially retries only the failed tasks that have no failed ancestors. [...] After a retried task completes, Snowflake reevaluates the conditions of its successors"
answers: [P17]
---
