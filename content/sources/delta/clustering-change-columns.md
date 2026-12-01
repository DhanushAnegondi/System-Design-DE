---
id: delta--clustering-change-columns
tool: delta
claim: "After clustering columns change, later OPTIMIZE and writes use them, and existing data is not rewritten."
url: https://docs.delta.io/latest/delta-clustering.html#change-clustering-columns
version: "latest (Delta Lake 3.1.0 and above)"
fetched: 2026-11-26
quote: "When you change clustering columns, subsequent OPTIMIZE and write operations use the new clustering approach, but existing data is not rewritten."
answers: []
---
