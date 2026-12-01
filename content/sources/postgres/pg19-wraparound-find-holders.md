---
id: postgres--pg19-wraparound-find-holders
tool: postgres
claim: "Long-running transactions are found by age of backend_xid or backend_xmin."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "checking pg_stat_activity for rows where age(backend_xid) or age(backend_xmin) is large."
answers: []
---
