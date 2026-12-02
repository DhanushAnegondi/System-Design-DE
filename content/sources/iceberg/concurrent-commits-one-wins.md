---
id: iceberg--concurrent-commits-one-wins
tool: iceberg
claim: "Of two commits on the same base version only one succeeds, and the other can usually be retried."
url: "https://iceberg.apache.org/spec/#commit-conflict-resolution-and-retry"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "When two commits happen at the same time and are based on the same version, only one commit will succeed. In most cases, the failed commit can be applied to the new current version"
answers: [IC-15]
---
