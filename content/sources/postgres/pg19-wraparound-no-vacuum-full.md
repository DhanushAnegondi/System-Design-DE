---
id: postgres--pg19-wraparound-no-vacuum-full
tool: postgres
claim: "When restoring from transaction ID exhaustion, do not use VACUUM FULL."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "Do not use VACUUM FULL in this scenario, because it requires an XID and will therefore fail"
answers: []
---
