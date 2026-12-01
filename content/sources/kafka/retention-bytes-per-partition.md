---
id: kafka--retention-bytes-per-partition
tool: kafka
claim: "retention.bytes has no size limit by default and is enforced per partition."
url: https://kafka.apache.org/44/configuration/topic-configs/
version: "4.4"
fetched: 2026-11-30
quote: "By default there is no size limit only a time limit. Since this limit is enforced at the partition level, multiply it by the number of partitions to compute the topic retention in bytes."
checked: "https://kafka.apache.org/44/configuration/topic-configs/"
answers: []
---
