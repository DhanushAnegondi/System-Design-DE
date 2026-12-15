---
id: kafka--librdkafka-gapless-excludes-timeout
tool: kafka
claim: "librdkafka's enable.gapless.guarantee does not cover messages that fail because message.timeout.ms ran out."
url: https://github.com/confluentinc/librdkafka/blob/v2.16.0/CONFIGURATION.md
version: "librdkafka 2.16.0"
fetched: 2026-12-14
quote: 'Messages failing due to message.timeout.ms are not covered by this guarantee.'
answers: [P16]
---
