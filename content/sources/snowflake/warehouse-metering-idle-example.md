---
id: snowflake--warehouse-metering-idle-example
tool: snowflake
claim: "The docs compute idle cost as credits_used_compute minus credits_attributed_compute_queries."
url: https://docs.snowflake.com/en/sql-reference/account-usage/warehouse_metering_history
version: "latest"
fetched: 2026-11-30
quote: "For example, to determine the cost of idle time for each warehouse for the last 10 days, execute the following statement: ... SELECT (SUM(credits_used_compute) - SUM(credits_attributed_compute_queries)) AS idle_cost"
checked: "https://docs.snowflake.com/en/sql-reference/account-usage/warehouse_metering_history"
answers: []
---
