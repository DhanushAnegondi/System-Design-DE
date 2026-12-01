---
id: postgres--pg16-sync-any-quorum
tool: postgres
claim: "ANY num_sync waits for that many of the listed standbys."
url: https://www.postgresql.org/docs/16/runtime-config-replication.html
version: "PostgreSQL 16 documentation"
fetched: 2026-11-28
quote: 'The keyword ANY, coupled with num_sync, specifies a quorum-based synchronous replication and makes transaction commits wait until their WAL records are replicated to at least num_sync listed standbys.'
answers: [H1]
---
