---
id: iceberg--snapshot-id-collision-guidance
tool: iceberg
claim: "Writers should generate positive snapshot ids that rarely collide, not from timestamps alone."
url: "https://iceberg.apache.org/spec/#assignment-of-snapshot-ids-and-current-snapshot-id"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "Writers should produce positive values for snapshot ids in a manner that minimizes the probability of id collisions"
answers: [IC-20]
---
