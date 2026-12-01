---
id: kafka--consumer-commit-order-semantics
tool: kafka
claim: "Reading, processing, and then saving the offset yields at-least-once delivery because a crash before saving the offset causes the next consumer to reprocess those messages."
url: https://kafka.apache.org/44/design/design/#message-delivery-semantics
version: "4.4"
fetched: 2026-11-26
quote: "It can read the messages, process the messages, and finally save its position. In this case there is a possibility that the consumer process crashes after processing messages but before saving its position."
answers: []
---
