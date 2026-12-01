---
id: kafka--committed-offsets-expire
tool: kafka
claim: "A subscribed consumer group's committed offsets are discarded once the offsets retention period has passed after the group becomes empty."
url: https://kafka.apache.org/44/configuration/broker-configs/#brokerconfigs_offsets.retention.minutes
version: "4.4"
fetched: 2026-11-27
quote: "committed offset of a specific partition will be expired and discarded when 1) this retention period has elapsed after the consumer group loses all its consumers (i.e. becomes empty)"
answers: [P30]
---
