---
id: kafka--latest-reset-loses-new-partition-records
tool: kafka
claim: "Increasing partitions while auto.offset.reset is latest may silently lose messages produced to a new partition before the consumer discovers it."
url: https://kafka.apache.org/44/configuration/consumer-configs/#auto.offset.reset
version: "4.4"
fetched: 2026-11-28
quote: "Note that increasing a topic's partition count while this config is set to latest may cause silent message loss"
answers: []
---
