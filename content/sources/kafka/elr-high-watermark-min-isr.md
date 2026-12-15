---
id: kafka--elr-high-watermark-min-isr
tool: kafka
claim: "Eligible leader replicas are on by default for new clusters from Kafka 4.1. Below min.insync.replicas the high watermark cannot advance, which makes some replicas outside the ISR safe to become leader."
url: https://kafka.apache.org/44/operations/eligible-leader-replicas/
version: "Apache Kafka 4.4 documentation"
fetched: 2026-12-14
quote: '(ELR is enabled by default on new clusters starting 4.1). As the "strict min ISR" rule has been generally applied, which means the high watermark for the data partition can''t advance if the size of the ISR is smaller than the min ISR(min.insync.replicas), it makes some replicas that are not in the ISR safe to become the leader.'
answers: [H1]
---
