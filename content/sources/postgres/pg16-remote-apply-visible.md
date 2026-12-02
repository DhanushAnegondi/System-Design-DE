---
id: postgres--pg16-remote-apply-visible
tool: postgres
claim: "synchronous_commit remote_apply waits until synchronous standbys have replayed the transaction."
url: https://www.postgresql.org/docs/16/warm-standby.html
version: "PostgreSQL 16 documentation"
fetched: 2026-11-28
quote: 'Setting synchronous_commit to remote_apply will cause each commit to wait until the current synchronous standbys report that they have replayed the transaction, making it visible to user queries.'
answers: [H1]
---
