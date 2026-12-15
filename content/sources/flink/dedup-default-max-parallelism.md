---
id: flink--dedup-default-max-parallelism
tool: flink
claim: "The default maximum parallelism is about one and a half times the operator parallelism, at least 128."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/datastream/execution/parallel/#setting-the-maximum-parallelism
version: "2.3"
fetched: 2026-12-15
quote: "The default setting for the maximum parallelism is roughly operatorParallelism + (operatorParallelism / 2) with a lower bound of 128 and an upper bound of 32768."
answers: [G21]
---
