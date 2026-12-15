---
id: kafka--elr-election-order
tool: kafka
claim: "The controller picks a leader from the ISR first, then an unfenced eligible leader replica."
url: https://kafka.apache.org/44/operations/eligible-leader-replicas/
version: "Apache Kafka 4.4 documentation"
fetched: 2026-12-14
quote: 'During the leader election, the controller will select the leaders with the following order: If ISR is not empty, select one of them. If ELR is not empty, select one that is not fenced.'
answers: [H1]
---
