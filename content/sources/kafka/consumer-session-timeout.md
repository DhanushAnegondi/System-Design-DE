---
id: kafka--consumer-session-timeout
tool: kafka
claim: "If the broker receives no heartbeat from a consumer before its session timeout expires, it removes that consumer from the group and starts a rebalance."
url: https://kafka.apache.org/44/configuration/consumer-configs/#session.timeout.ms
version: "4.4"
fetched: 2026-11-26
quote: "If no heartbeats are received by the broker before the expiration of this session timeout, then the broker will remove this client from the group and initiate a rebalance."
answers: []
---
