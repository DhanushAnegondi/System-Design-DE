---
id: flink--watermark-alignment-fast-input-buffers
tool: flink
claim: "A lagging input can make a downstream operator buffer much data from fast inputs."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/datastream/event-time/generating_watermarks/
version: "2.3"
fetched: 2026-11-29
quote: "such operator might need to buffer excessive amount of data coming from the fast inputs, as the minimal watermark from all of its inputs is held back by the lagging input."
answers: [C4, C6]
---
