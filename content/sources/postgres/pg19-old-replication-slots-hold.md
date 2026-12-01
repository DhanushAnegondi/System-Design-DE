---
id: postgres--pg19-old-replication-slots-hold
tool: postgres
claim: "Old replication slots with a large xmin age should be dropped."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "Use pg_replication_slots to find slots where age(xmin) or age(catalog_xmin) is large."
answers: []
---
