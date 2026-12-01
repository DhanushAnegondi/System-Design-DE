---
id: kafka--idempotence-preserves-order-five-in-flight
tool: kafka
claim: "Kafka's idempotence needs at most 5 requests in flight (ordering preserved for any allowed value), retries above 0 and acks=all."
url: https://kafka.apache.org/44/configuration/producer-configs/#enable.idempotence
version: "4.4"
fetched: 2026-11-27
quote: 'enabling idempotence requires max.in.flight.requests.per.connection to be less than or equal to 5 (with message ordering preserved for any allowable value)'
answers: [P16]
---
