---
id: postgres--pg16-exported-snapshot-handoff
tool: postgres
claim: "A slot created through the streaming replication interface exports a snapshot after which all changes are in the stream."
url: https://www.postgresql.org/docs/16/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS
version: "16"
fetched: 2026-11-29
quote: "When a new replication slot is created using the streaming replication interface [...] a snapshot is exported [...] which will show exactly the state of the database after which all changes will be included in the change stream."
answers: [H5]
---
