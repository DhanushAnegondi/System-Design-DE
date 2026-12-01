---
id: postgres--pg16-on-conflict-do-nothing-unseen
tool: postgres
claim: "In Read Committed, ON CONFLICT DO NOTHING may skip a row because of a transaction the insert's snapshot cannot see."
url: https://www.postgresql.org/docs/16/transaction-iso.html
version: "16"
fetched: 2026-11-29
quote: "INSERT with an ON CONFLICT DO NOTHING clause may have insertion not proceed for a row due to the outcome of another transaction whose effects are not visible to the INSERT snapshot."
answers: []
---
