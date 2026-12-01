---
id: kafka--retention-is-a-read-deadline
tool: kafka
claim: "With the delete cleanup policy, retention.ms limits how long a log is kept, so it sets how soon consumers must read."
url: https://kafka.apache.org/44/configuration/topic-configs/#retention.ms
version: "4.4"
fetched: 2026-11-27
quote: "This configuration controls the maximum time we will retain a log before we will discard old log segments to free up space if we are using the \"delete\" retention policy. This represents an SLA on how soon consumers must read their data."
answers: [P30]
---
