---
id: kafka--consumer-rebalance-max-poll-interval
tool: kafka
claim: "If a consumer does not call poll() before max.poll.interval.ms expires, Kafka treats it as failed and rebalances the group to reassign its partitions."
url: https://kafka.apache.org/44/configuration/consumer-configs/#max.poll.interval.ms
version: "4.4"
fetched: 2026-11-26
quote: "If poll() is not called before expiration of this timeout, then the consumer is considered failed and the group will rebalance in order to reassign the partitions to another member."
answers: []
---
