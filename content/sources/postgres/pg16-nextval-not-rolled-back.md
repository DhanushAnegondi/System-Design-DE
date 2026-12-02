---
id: postgres--pg16-nextval-not-rolled-back
tool: postgres
claim: "A value taken by nextval is not given back when the transaction aborts."
url: https://www.postgresql.org/docs/16/functions-sequence.html
version: "16"
fetched: 2026-11-28
quote: "the value obtained by nextval is not reclaimed for re-use if the calling transaction later aborts."
answers: [H4]
---
