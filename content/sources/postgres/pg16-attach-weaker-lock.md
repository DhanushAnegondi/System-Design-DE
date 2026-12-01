---
id: postgres--pg16-attach-weaker-lock
tool: postgres
claim: "ATTACH PARTITION needs only SHARE UPDATE EXCLUSIVE on the parent; CREATE TABLE ... PARTITION OF needs ACCESS EXCLUSIVE."
url: "https://www.postgresql.org/docs/16/ddl-partitioning.html"
version: "16"
fetched: 2026-11-28
quote: "the ATTACH PARTITION operation requires only SHARE UPDATE EXCLUSIVE lock on the partitioned table, as opposed to the ACCESS EXCLUSIVE lock that is required by CREATE TABLE ... PARTITION OF"
answers: [P25]
---
