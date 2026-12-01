---
id: iceberg--deleted-file-marked-in-manifest
tool: iceberg
claim: "In v1 to v3, a replaced or deleted file is recorded in its manifest entry with status 2 and the deleting snapshot id."
url: "https://iceberg.apache.org/spec/#manifest-schema"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "When a file is replaced or deleted from the dataset, its manifest entry fields store the snapshot ID in which the file was deleted and status 2 (deleted)."
answers: [IC-13]
---
