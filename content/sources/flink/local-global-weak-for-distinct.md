---
id: flink--local-global-weak-for-distinct
tool: flink
claim: "Local-global handles skew for sum, count, max, min and avg, but not well for distinct aggregation."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/table/tuning/
version: "2.3"
fetched: 2026-11-27
quote: "Local-Global optimization is effective to eliminate data skew for general aggregation, such as SUM, COUNT, MAX, MIN, AVG. But its performance is not satisfactory when dealing with distinct aggregation."
answers: [P14]
---
