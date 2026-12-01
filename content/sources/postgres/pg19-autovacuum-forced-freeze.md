---
id: postgres--pg19-autovacuum-forced-freeze
tool: postgres
claim: "Autovacuum is forced for wraparound even when autovacuum is disabled."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "autovacuum is invoked on any table that might contain unfrozen rows with XIDs older than the age specified by the configuration parameter autovacuum_freeze_max_age. (This will happen even if autovacuum is disabled.)"
answers: []
---
