---
id: postgres--pg19-business-rules-need-locks
tool: postgres
claim: "Business rules enforced at Repeatable Read are unlikely to work without explicit locks."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "Attempts to enforce business rules by transactions running at this isolation level are not likely to work correctly without careful use of explicit locks"
answers: []
---
