---
id: iceberg--commit-retry-on-stale-base
tool: iceberg
claim: "A writer whose base snapshot is no longer current must retry on the new current version."
url: "https://iceberg.apache.org/spec/#optimistic-concurrency"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "If the snapshot on which an update is based is no longer current, the writer must retry the update based on the new current version."
answers: [IC-10, IC-15]
---
