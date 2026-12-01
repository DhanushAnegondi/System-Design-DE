---
id: postgres--pg16-detach-concurrently-weaker-lock
tool: postgres
claim: "DETACH CONCURRENTLY needs only SHARE UPDATE EXCLUSIVE on the parent."
url: "https://www.postgresql.org/docs/16/ddl-partitioning.html"
version: "16"
fetched: 2026-11-28
quote: "allows the detach operation to require only SHARE UPDATE EXCLUSIVE lock on the parent table"
answers: [P25]
---
