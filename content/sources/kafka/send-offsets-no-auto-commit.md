---
id: kafka--send-offsets-no-auto-commit
tool: kafka
claim: "When committing offsets with sendOffsetsToTransaction, disable enable.auto.commit and do not commit offsets manually on the consumer."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html
version: "4.4"
fetched: 2026-12-14
quote: "Note, that the consumer should have enable.auto.commit=false and should also not commit offsets manually (via sync or async commits)."
answers: [P10]
---
