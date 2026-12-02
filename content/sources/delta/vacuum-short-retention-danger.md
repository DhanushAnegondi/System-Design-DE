---
id: delta--vacuum-short-retention-danger
tool: delta
claim: "Vacuuming files still in use can fail readers or corrupt the table."
url: https://docs.delta.io/delta-utility/
version: "latest (unversioned page)"
fetched: 2026-11-28
quote: "If VACUUM cleans up active files, concurrent readers can fail or, worse, tables can be corrupted when VACUUM deletes files that have not yet been committed."
answers: []
---
