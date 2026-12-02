---
id: postgres--pg16-stats-restricted-to-own-sessions
tool: postgres
claim: "Ordinary users see many columns as null for other sessions; superusers and pg_read_all_stats see everything."
url: https://www.postgresql.org/docs/16/monitoring-stats.html
version: "16"
fetched: 2026-11-28
quote: "In rows about other sessions, many columns will be null. [...] Superusers and roles with privileges of built-in role pg_read_all_stats"
answers: [P21]
---
