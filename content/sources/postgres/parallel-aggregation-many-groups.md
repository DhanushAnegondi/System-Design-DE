---
id: postgres--parallel-aggregation-many-groups
tool: postgres
claim: "With many groups relative to input rows, parallel aggregation gives no benefit and the planner is unlikely to choose it."
url: https://www.postgresql.org/docs/16/parallel-plans.html
version: "16"
fetched: 2026-11-27
quote: "there is clearly going to be no performance benefit to using parallel aggregation. The query planner takes this into account during the planning process and is unlikely to choose parallel aggregate in this scenario."
answers: [P14]
---
