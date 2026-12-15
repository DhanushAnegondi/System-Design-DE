---
id: druid--kafka-rollup-best-effort
tool: druid
claim: "Rollup from Kafka ingestion is best-effort: several segments can hold rows with the same time and dimensions."
url: https://druid.apache.org/docs/latest/ingestion/rollup
version: "latest docs (Druid 39.0.0)"
fetched: 2026-12-15
quote: "Best-effort rollup: Druid may not perfectly aggregate input data. Therefore, multiple segments might contain rows with the same timestamp and dimension values. ... Kafka indexing service Always best-effort."
answers: []
---
