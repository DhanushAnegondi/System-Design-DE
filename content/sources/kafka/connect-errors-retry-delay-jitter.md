---
id: kafka--connect-errors-retry-delay-jitter
tool: kafka
claim: "Kafka Connect errors.retry.delay.max.ms caps the wait between consecutive retries (default 60000 ms) and adds jitter once reached to avoid thundering herds."
url: https://kafka.apache.org/44/configuration/kafka-connect-configs/#sinkconnectorconfigs_errors.retry.delay.max.ms
version: "4.4"
fetched: 2026-11-26
quote: "The maximum duration in milliseconds between consecutive retry attempts. Jitter will be added to the delay once this limit is reached to prevent thundering herd issues."
answers: []
---
