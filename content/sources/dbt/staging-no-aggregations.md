---
id: dbt--staging-no-aggregations
tool: dbt
claim: "dbt's guide keeps aggregations out of staging models so that their grain does not change."
url: https://docs.getdbt.com/best-practices/how-we-structure/2-staging
version: "latest (best practices guide)"
fetched: 2026-11-27
quote: "if we start changing the grain of our tables by grouping in this layer, we’ll lose access to source data that we’ll likely need at some point."
answers: [M6]
---
