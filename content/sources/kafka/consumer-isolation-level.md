---
id: kafka--consumer-isolation-level
tool: kafka
claim: "A consumer's isolation.level defaults to read_uncommitted (returning aborted transactional records), while read_committed returns only committed transactional records."
url: https://kafka.apache.org/44/configuration/consumer-configs/#isolation.level
version: "4.4"
fetched: 2026-11-26
quote: "If set to read_committed, consumer.poll() will only return transactional messages which have been committed. If set to read_uncommitted (the default), consumer.poll() will return all messages, even transactional messages which have been aborted."
answers: []
---
