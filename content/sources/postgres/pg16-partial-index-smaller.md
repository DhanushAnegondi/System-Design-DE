---
id: postgres--pg16-partial-index-smaller
tool: postgres
claim: "Leaving unneeded rows out of a partial index reduces its size."
url: https://www.postgresql.org/docs/16/indexes-partial.html
version: "16"
fetched: 2026-11-29
quote: "This reduces the size of the index, which will speed up those queries that do use the index."
answers: [G14]
---
