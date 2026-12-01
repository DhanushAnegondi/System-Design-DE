---
id: kafka--producer-retries-can-reorder
tool: kafka
claim: "With idempotence off, retries and more than one request in flight can change record order."
url: https://kafka.apache.org/44/configuration/producer-configs/#enable.idempotence
version: "4.4"
fetched: 2026-11-27
quote: 'Allowing retries while setting enable.idempotence to false and max.in.flight.requests.per.connection to greater than 1 will potentially change the ordering of records'
answers: [P16]
---
