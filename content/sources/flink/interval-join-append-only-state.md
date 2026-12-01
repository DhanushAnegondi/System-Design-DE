---
id: flink--interval-join-append-only-state
tool: flink
claim: "An interval join takes append-only tables with time attributes, so old state can be removed."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/joins/
version: "2.3"
fetched: 2026-11-27
quote: "interval join only supports append-only tables with time attributes. Since time attributes are quasi-monotonic increasing, Flink can remove old values from its state"
answers: [P12]
---
