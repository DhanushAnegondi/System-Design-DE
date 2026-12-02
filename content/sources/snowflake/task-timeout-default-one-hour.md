---
id: snowflake--task-timeout-default-one-hour
tool: snowflake
claim: "USER_TASK_TIMEOUT_MS is the time limit on a single task run and defaults to 3,600,000 ms, one hour; with STATEMENT_TIMEOUT_IN_SECONDS also set, the lowest non-zero value applies."
url: https://docs.snowflake.com/en/sql-reference/sql/create-task
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "Specifies the time limit on a single run of the task before it times out (in milliseconds). [...] non-zero value of the two parameters. [...] Default: 3600000 (1 hour)"
checked: "https://docs.snowflake.com/en/sql-reference/sql/create-task"
answers: [G10]
---
