---
id: iceberg--catalog-metadata-pointer
tool: iceberg
claim: "For metastore tables, the atomic swap can be implemented by a check-and-put on a pointer stored in a metastore or database."
url: "https://iceberg.apache.org/spec/#metastore-tables"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "The atomic swap needed to commit new versions of table metadata can be implemented by storing a pointer in a metastore or database that is updated with a check-and-put operation"
answers: [IC-02, IC-10]
---
