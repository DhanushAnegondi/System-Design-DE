---
id: postgres--logicalrep-relation-before-dml
tool: postgres
claim: "A Relation message precedes the first DML message for a table, and a new one is sent when the table's definition changes."
url: https://www.postgresql.org/docs/19/protocol-logical-replication.html
version: "19"
fetched: 2026-12-15
quote: "Before the first DML message for a given relation OID, a Relation message will be sent, describing the schema of that relation. Subsequently, a new Relation message will be sent if the relation's definition has changed since the last Relation message was sent for it."
answers: []
---
