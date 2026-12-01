---
id: delta--schema-evolution-per-operation
tool: delta
claim: "Delta advises enabling schema evolution per operation (WITH SCHEMA EVOLUTION or the mergeSchema option), not for the whole session."
url: https://docs.delta.io/latest/delta-batch.html
version: "Delta Lake latest docs"
fetched: 2026-11-29
quote: "Enabling schema evolution session-wide is not recommended because it can lead to unintended schema changes across multiple operations [...] Instead, enable schema evolution for each individual operation using WITH SCHEMA EVOLUTION, .withSchemaEvolution(), or the mergeSchema option."
answers: []
---
