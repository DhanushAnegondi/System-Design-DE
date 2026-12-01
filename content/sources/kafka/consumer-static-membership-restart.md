---
id: kafka--consumer-static-membership-restart
tool: kafka
claim: "Under dynamic membership, consumer member IDs are ephemeral and change on restart and rejoin, triggering rebalances unless static membership is configured."
url: https://kafka.apache.org/44/design/design/#static-membership
version: "4.4"
fetched: 2026-11-26
quote: "The rebalance protocol relies on the group coordinator to allocate entity ids to group members. These generated ids are ephemeral and will change when members restart and rejoin."
answers: []
---
