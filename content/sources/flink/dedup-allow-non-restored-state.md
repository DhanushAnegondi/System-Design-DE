---
id: flink--dedup-allow-non-restored-state
tool: flink
claim: A restore can skip savepoint state that no longer maps to an operator in the new program.
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/state/savepoints/
version: "2.3"
fetched: 2026-12-15
quote: "If you dropped an operator, you can allow to skip state that cannot be mapped to the new program via --allowNonRestoredState"
answers: [G21]
---
