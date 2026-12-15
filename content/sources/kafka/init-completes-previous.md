---
id: kafka--init-completes-previous
tool: kafka
claim: "Initialising a producer completes or aborts transactions left by an earlier one with the same transactional.id."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html
version: "4.4"
fetched: 2026-11-27
quote: "Ensures any transactions initiated by previous instances of the producer with the same transactional.id are completed. If the previous instance had failed with a transaction in progress, it will be aborted."
answers: [P10, C2]
---
