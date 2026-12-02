---
id: flink--checkpoint-timeout-counts-as-failure
tool: flink
claim: "A checkpoint that expires after its timeout is one of the failure reasons the tolerable checkpoint failure number counts."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/datastream/fault-tolerance/checkpointing/
version: "2.3"
fetched: 2026-11-29
quote: "This only applies to the following failure reasons: IOException on the Job Manager, failures in the async phase on the Task Managers and checkpoint expiration due to a timeout."
answers: [D7]
---
