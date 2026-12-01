---
id: postgres--pg16-where-reevaluated
tool: postgres
claim: "Under Read Committed, an update re-evaluates its WHERE clause against the updated row."
url: https://www.postgresql.org/docs/16/transaction-iso.html
version: "16"
fetched: 2026-11-27
quote: "The search condition of the command (the WHERE clause) is re-evaluated to see if the updated version of the row still matches the search condition."
answers: [P11]
---
