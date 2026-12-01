---
id: kafka--consumer-session-timeout-protocol
tool: kafka
claim: "The client session.timeout.ms does not apply with group.protocol=consumer, where a broker setting controls the session timeout."
url: https://kafka.apache.org/44/configuration/consumer-configs/#session.timeout.ms
version: "4.4"
fetched: 2026-11-26
quote: "Note that this client configuration is not supported when group.protocol is set to \"consumer\". In that case, session timeout is controlled by the broker config group.consumer.session.timeout.ms."
answers: []
---
