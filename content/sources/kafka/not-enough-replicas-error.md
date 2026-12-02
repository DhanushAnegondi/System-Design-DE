---
id: kafka--not-enough-replicas-error
tool: kafka
claim: "With acks=all and too few in-sync replicas the producer gets NotEnoughReplicas or NotEnoughReplicasAfterAppend."
url: https://kafka.apache.org/44/configuration/topic-configs/
version: "Apache Kafka 4.4 documentation"
fetched: 2026-11-28
quote: 'If acks=all and the current ISR set contains fewer than min.insync.replicas members, then the producer will raise an exception (either NotEnoughReplicas or NotEnoughReplicasAfterAppend).'
answers: [H1,G18]
---
