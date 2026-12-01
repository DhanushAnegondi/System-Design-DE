---
id: postgres--pg16-truncate-rolls-back
tool: postgres
claim: "A TRUNCATE is rolled back if the surrounding transaction does not commit."
url: https://www.postgresql.org/docs/16/sql-truncate.html
version: "16"
fetched: 2026-11-27
quote: "the truncation will be safely rolled back if the surrounding transaction does not commit."
answers: [P01]
---
