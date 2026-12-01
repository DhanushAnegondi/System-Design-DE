---
id: kafka--consumer-commit-before-process
tool: kafka
claim: "Saving the position before processing yields at-most-once delivery: after a crash, the process that takes over starts at the saved position even though some earlier messages were not processed."
url: https://kafka.apache.org/44/design/design/#message-delivery-semantics
version: "4.4"
fetched: 2026-11-26
quote: "It can read the messages, then save its position in the log, and finally process the messages. In this case there is a possibility that the consumer process crashes after saving its position but before saving the output of its message processing."
answers: []
---
