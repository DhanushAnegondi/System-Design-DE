---
id: kafka--send-offsets-group-metadata-fencing
tool: kafka
claim: "Passing the consumer's own group metadata to sendOffsetsToTransaction gives stronger fencing than passing only the group id."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html
version: "4.4"
fetched: 2026-12-14
quote: "the specified groupMetadata should be extracted from the used consumer via KafkaConsumer.groupMetadata() to leverage consumer group metadata. This will provide stronger fencing than just supplying the consumerGroupId"
answers: [P10]
---
