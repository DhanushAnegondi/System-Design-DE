---
id: kafka--read-committed-stops-at-open
tool: kafka
claim: "A read_committed consumer reads only up to the first offset of an open transaction."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html
version: "4.4"
fetched: 2026-11-27
quote: "the offset of the first message in the partition belonging to an open transaction. ... A read_committed consumer will only read up to the LSO and filter out any transactional messages which have been aborted."
answers: [P10]
---
