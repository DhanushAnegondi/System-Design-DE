---
id: delta--partitioning-cardinality-and-size
tool: delta
claim: "Delta Lake advises against partitioning on high-cardinality columns and recommends partitioning only when each partition holds at least 1 GB."
url: https://docs.delta.io/latest/best-practices.html#choose-the-right-partition-column
version: "latest (unversioned page)"
fetched: 2026-11-26
quote: "If the cardinality of a column will be very high, do not use that column for partitioning. ... You can partition by a column if you expect data in that partition to be at least 1 GB."
answers: []
---
