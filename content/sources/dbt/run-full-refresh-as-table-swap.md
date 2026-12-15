---
id: dbt--run-full-refresh-as-table-swap
tool: dbt
claim: "dbt run --full-refresh treats incremental models as table models, and on transactional adapters dbt run builds under a temporary name before dropping and renaming."
url: https://docs.getdbt.com/reference/commands/run
version: "unversioned page"
fetched: 2026-12-14
quote: "dbt run minimizes downtime by first building each model with a temporary name, then dropping and renaming within a single transaction (for adapters that support transactions). ... If you provide the --full-refresh flag to dbt run, dbt will treat incremental models as table models."
answers: [P01]
---
