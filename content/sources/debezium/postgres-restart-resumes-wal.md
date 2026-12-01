---
id: debezium--postgres-restart-resumes-wal
tool: debezium
claim: "When a gracefully stopped Debezium PostgreSQL connector restarts, it resumes where it left off and emits events for all WAL changes recorded while it was stopped."
url: https://debezium.io/documentation/reference/stable/connectors/postgresql.html#postgresql-connector-is-stopped-for-a-duration
version: "3.7 (stable)"
fetched: 2026-11-26
quote: "When the connector restarts, it resumes streaming changes where it left off. That is, it generates change event records for all database changes that were made while the connector was stopped."
answers: []
---
