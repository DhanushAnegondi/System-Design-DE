---
id: kafka--by-duration-exceeds-metadata-age
tool: kafka
claim: "With the classic group protocol, the by_duration value must exceed metadata.max.age.ms (client default 300000 ms) plus the rebalance time, for example by_duration:PT6M."
url: https://kafka.apache.org/44/configuration/consumer-configs/#auto.offset.reset
version: "4.4"
fetched: 2026-11-28
quote: "With the classic group protocol, new partitions are discovered through periodic metadata refresh and a subsequent rebalance, so the duration must exceed metadata.max.age.ms (client default 300000 ms) plus the rebalance time, for example by_duration:PT6M."
answers: []
---
