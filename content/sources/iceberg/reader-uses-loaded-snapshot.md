---
id: iceberg--reader-uses-loaded-snapshot
tool: iceberg
claim: "Readers use the snapshot current when they loaded table metadata until they refresh."
url: "https://iceberg.apache.org/spec/#optimistic-concurrency"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "Readers use the snapshot that was current when they load the table metadata and are not affected by changes until they refresh and pick up a new metadata location."
answers: [IC-11, IC-16]
---
