---
id: flink--lookup-join-at-processing-time
tool: flink
claim: "A lookup join uses the rows present when the record is processed and does not update the result later."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/joins/
version: "2.3"
fetched: 2026-11-27
quote: "at the point in time when the Orders row is processed by the join operator. It also prevents that the join result is updated when a joined Customer row is updated in the future."
answers: [P12]
---
