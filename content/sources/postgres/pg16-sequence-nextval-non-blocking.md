---
id: postgres--pg16-sequence-nextval-non-blocking
tool: postgres
claim: "PostgreSQL sequences hand out numbers without blocking concurrent transactions, so IDs are not assigned in commit order."
url: https://www.postgresql.org/docs/16/functions-sequence.html
version: "16"
fetched: 2026-12-14
quote: "To avoid blocking concurrent transactions that obtain numbers from the same sequence, the value obtained by nextval is not reclaimed for re-use if the calling transaction later aborts."
answers: [P12]
---
