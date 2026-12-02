---
id: postgres--pg16-refresh-concurrently-allows-selects
tool: postgres
claim: "Without CONCURRENTLY a refresh could block readers; with it, selects are not locked out."
url: https://www.postgresql.org/docs/16/sql-refreshmaterializedview.html
version: "PostgreSQL 16"
fetched: 2026-11-28
quote: "Refresh the materialized view without locking out concurrent selects on the materialized view. Without this option a refresh which affects a lot of rows will tend to use fewer resources and complete more quickly, but could block other connections which are trying to read from the materialized view."
answers: []
---
