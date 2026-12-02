---
id: postgres--pg19-serializable-read-not-valid-until-commit
tool: postgres
claim: "Data read by a Serializable transaction is not valid until it commits."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "any data read from a permanent user table not be considered valid until the transaction which read it has successfully committed."
answers: []
---
