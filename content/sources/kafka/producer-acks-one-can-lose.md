---
id: kafka--producer-acks-one-can-lose
tool: kafka
claim: "With acks=1 an acknowledged record can be lost if the leader fails before followers copy it."
url: https://kafka.apache.org/44/configuration/producer-configs/
version: "4.4"
fetched: 2026-11-28
quote: "should the leader fail immediately after acknowledging the record but before the followers have replicated it then the record will be lost."
answers: [G16]
---
