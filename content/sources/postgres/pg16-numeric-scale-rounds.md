---
id: postgres--pg16-numeric-scale-rounds
tool: postgres
claim: "A value with more fractional digits than the declared scale of a numeric column is rounded to that scale."
url: https://www.postgresql.org/docs/16/datatype-numeric.html
version: "16"
fetched: 2026-11-28
quote: "If the scale of a value to be stored is greater than the declared scale of the column, the system will round the value to the specified number of fractional digits."
answers: [PG-06]
---
