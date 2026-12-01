---
id: postgres--pg19-retry-includes-logic
tool: postgres
claim: "A retry must redo the whole transaction including the logic that chose the SQL and values."
url: https://www.postgresql.org/docs/19/mvcc-serialization-failure-handling.html
version: "19"
fetched: 2026-11-29
quote: "It is important to retry the complete transaction, including all logic that decides which SQL to issue and/or which values to use."
answers: []
---
