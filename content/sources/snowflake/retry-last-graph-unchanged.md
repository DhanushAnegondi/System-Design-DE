---
id: snowflake--retry-last-graph-unchanged
tool: snowflake
claim: "RETRY LAST works only if the task graph has not been modified since its last run, and within 14 days."
url: https://docs.snowflake.com/en/sql-reference/sql/execute-task
version: "stable"
fetched: 2026-12-14
quote: "The task graph must not have been modified since it was last run. The last failed graph run’s first attempt must have been executed in the last 14 days."
answers: [P17]
---
