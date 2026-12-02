---
id: dbt--incremental-is-incremental-conditions
tool: dbt
claim: "dbt's is_incremental() is true only when the model's table exists, full-refresh is not passed and the model is materialized as incremental."
url: https://docs.getdbt.com/docs/build/incremental-models
version: "unversioned page"
fetched: 2026-11-27
quote: "The model must already exist as a table in the database [...] flag is not passed [...] The running model is configured with materialized='incremental'"
answers: [P01]
---
