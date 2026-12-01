---
id: flink--window-state-size-by-function
tool: flink
claim: "Reduce and aggregate functions keep one value per window; a ProcessWindowFunction accumulates all elements."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/datastream/operators/windows/
version: "2.3"
fetched: 2026-11-27
quote: "they eagerly aggregate elements and store only one value per window. In contrast, just using a ProcessWindowFunction requires accumulating all elements."
answers: [P15]
---
