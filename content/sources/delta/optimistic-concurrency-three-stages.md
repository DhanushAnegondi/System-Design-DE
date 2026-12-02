---
id: delta--optimistic-concurrency-three-stages
tool: delta
claim: "Under optimistic concurrency control, if a write conflicts with a concurrent commit, it fails with a concurrent modification exception instead of corrupting the table as a plain Parquet write would."
url: https://docs.delta.io/latest/concurrency-control.html#optimistic-concurrency-control
version: "latest (unversioned page)"
fetched: 2026-11-26
quote: "if there are conflicts, the write operation fails with a concurrent modification exception rather than corrupting the table as would happen with the write operation on a Parquet table."
answers: []
---
