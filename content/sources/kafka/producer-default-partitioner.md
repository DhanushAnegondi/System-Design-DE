---
id: kafka--producer-default-partitioner
tool: kafka
claim: "By default, a Kafka producer hashes the record key to pick a partition, or uses a sticky partition that rotates after batch.size bytes when no key is set."
url: https://kafka.apache.org/44/configuration/producer-configs/#partitioner.class
version: "4.4"
fetched: 2026-11-26
quote: "choose a partition based on a hash of the key. If no partition or key is present, choose the sticky partition that changes when at least batch.size bytes are produced to the partition."
answers: []
---
