---
id: spark--explain-partial-sum-then-exchange
tool: spark
claim: "A grouped sum's physical plan can show a partial_sum aggregate below a hash-partitioning Exchange and a final aggregate above it."
url: https://spark.apache.org/docs/latest/sql-ref-syntax-qry-explain.html
version: "latest"
fetched: 2026-11-27
quote: "Exchange hashpartitioning(k#33, 200), true, [id=#59] +- *(1) HashAggregate(keys=[k#33], functions=[partial_sum("
answers: [P14]
---
