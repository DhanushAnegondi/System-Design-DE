---
id: postgres--pg16-two-selects-differ
tool: postgres
claim: "Under Read Committed, two SELECTs in one transaction can see different data."
url: https://www.postgresql.org/docs/16/transaction-iso.html
version: "16"
fetched: 2026-11-27
quote: "two successive SELECT commands can see different data, even though they are within a single transaction, if other transactions commit changes"
answers: [P10]
---
