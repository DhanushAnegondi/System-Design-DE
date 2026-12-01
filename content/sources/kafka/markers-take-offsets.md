---
id: kafka--markers-take-offsets
tool: kafka
claim: "Commit and abort markers are not returned to applications but take offsets in the log."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html
version: "4.4"
fetched: 2026-11-27
quote: "These markers are not returned to applications, yet have an offset in the log. As a result, applications reading from topics with transactional messages will see gaps in the consumed offsets."
answers: [P10]
---
