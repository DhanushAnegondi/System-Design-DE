---
id: postgres--logicalrep-transactions-one-by-one
tool: postgres
claim: "The logical replication protocol sends whole transactions one by one: everything between a Begin and a Commit belongs to one transaction."
url: https://www.postgresql.org/docs/19/protocol-logical-replication.html
version: "19"
fetched: 2026-12-15
quote: "The logical replication protocol sends individual transactions one by one. This means that all messages between a pair of Begin and Commit messages belong to the same transaction."
answers: []
---
