---
id: postgres--numeric-precision-overflow-errors
tool: postgres
claim: "A value with more integer digits than numeric(p,s) allows raises an error."
url: https://www.postgresql.org/docs/19/datatype-numeric.html#DATATYPE-NUMERIC-DECIMAL
version: "19"
fetched: 2026-11-25
quote: "Then, if the number of digits to the left of the decimal point exceeds the declared precision minus the declared scale, an error is raised."
answers: [PG-06]
---
