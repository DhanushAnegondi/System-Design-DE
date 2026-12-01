---
id: kafka--no-visibility-below-min-isr
tool: kafka
claim: "With any acks setting, a message is not visible to consumers while the in-sync replicas are fewer than min.insync.replicas."
url: https://kafka.apache.org/44/design/design/
version: "Apache Kafka 4.4 documentation"
fetched: 2026-11-28
quote: 'Regardless of the acks setting, the messages will not be visible to the consumers until all the following conditions are met: [...] The number of the in-sync replicas is no less than the min.insync.replicas setting.'
answers: [H1]
---
