---
id: postgres--partitionwise-aggregate-needs-key
tool: postgres
claim: "If GROUP BY lacks the partition keys, each partition can only be partially aggregated and must be finalized later."
url: https://www.postgresql.org/docs/16/runtime-config-query.html
version: "16"
fetched: 2026-11-27
quote: "which allows grouping or aggregation on partitioned tables to be performed separately for each partition. If the GROUP BY clause does not include the partition keys, only partial aggregation can be performed on a per-partition basis, and finalization must be performed later."
answers: [P14]
---
