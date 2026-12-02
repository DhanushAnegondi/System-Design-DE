---
id: kafka--producer-app-resends-not-deduplicated
tool: kafka
claim: "Kafka's idempotent producer cannot de-duplicate records the application sends again."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html
version: "4.4"
fetched: 2026-11-27
quote: 'it is imperative to avoid application level re-sends since these cannot be de-duplicated.'
answers: [P05]
---
