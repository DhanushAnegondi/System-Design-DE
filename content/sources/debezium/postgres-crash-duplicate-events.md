---
id: debezium--postgres-crash-duplicate-events
tool: debezium
claim: "After a crash, replacement Debezium PostgreSQL tasks resume from the last recorded offset and can emit duplicate events that were already processed before the crash."
url: https://debezium.io/documentation/reference/stable/connectors/postgresql.html#postgresql-kafka-connect-process-crashes
version: "3.7 (stable)"
fetched: 2026-11-26
quote: "This means that the new replacement tasks might generate some of the same change events that were processed just prior to the crash."
answers: []
---
