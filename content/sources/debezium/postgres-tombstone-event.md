---
id: debezium--postgres-tombstone-event
tool: debezium
claim: "The Debezium PostgreSQL connector follows each delete event with a tombstone event carrying the same key and a null value for Kafka log compaction."
url: https://debezium.io/documentation/reference/stable/connectors/postgresql.html#postgresql-delete-events
version: "3.7 (stable)"
fetched: 2026-11-26
quote: "To make this possible, the PostgreSQL connector follows a delete event with a special tombstone event that has the same key but a null value."
answers: []
---
