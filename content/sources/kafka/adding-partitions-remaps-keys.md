---
id: kafka--adding-partitions-remaps-keys
tool: kafka
claim: "Adding partitions to a topic can route an existing key to a different partition, which can affect ordering for that key."
url: https://kafka.apache.org/44/operations/basic-kafka-operations/
version: "4.4"
fetched: 2026-11-26
quote: "messages with the same key may be routed to different partitions after the expansion, potentially affecting message ordering guarantees for existing keys. Kafka will not attempt to automatically redistribute existing data."
answers: []
---
