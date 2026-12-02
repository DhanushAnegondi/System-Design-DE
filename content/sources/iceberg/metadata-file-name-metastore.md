---
id: iceberg--metadata-file-name-metastore
tool: iceberg
claim: "For metastore tables, a metadata file is named with its version number and a random UUID."
url: "https://iceberg.apache.org/spec/#metastore-tables"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "Each version of table metadata is stored in a metadata folder under the table’s base location using a naming scheme that includes a version and UUID: <V>-<random-uuid>.metadata.json."
answers: [IC-04, IC-20]
---
