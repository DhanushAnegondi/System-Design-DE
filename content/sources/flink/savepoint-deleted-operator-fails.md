---
id: flink--savepoint-deleted-operator-fails
tool: flink
claim: "A restore fails by default if the savepoint holds state for a deleted operator."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/state/savepoints/
version: "2.3"
fetched: 2026-11-29
quote: "If you restore from a savepoint that contains state for an operator that has been deleted, this will therefore fail. [...] by setting the --allowNonRestoredState"
answers: [C5]
---
