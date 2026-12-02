---
id: iceberg--snapshot-id-java-random
tool: iceberg
claim: "The Java reference implementation derives pseudo-random snapshot ids from a type 4 UUID."
url: "https://iceberg.apache.org/spec/#assignment-of-snapshot-ids-and-current-snapshot-id"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "The reference Java implementation uses a type 4 uuid and XORs the 8 most significant bytes with the 8 least significant bytes then ANDs with the maximum long value"
answers: [IC-20]
---
