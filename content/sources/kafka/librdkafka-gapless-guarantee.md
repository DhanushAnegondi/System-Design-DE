---
id: kafka--librdkafka-gapless-guarantee
tool: kafka
claim: "librdkafka 2.16.0 has an experimental enable.gapless.guarantee setting (default false) that stops the producer on an error that could leave a gap when a batch fails."
url: https://github.com/confluentinc/librdkafka/blob/v2.16.0/CONFIGURATION.md
version: "librdkafka 2.16.0"
fetched: 2026-11-27
quote: 'When set to true, any error that could result in a gap in the produced message series when a batch of messages fails, will raise a fatal error'
answers: [P16]
---
