---
id: iceberg--manifest-lists-data-files
tool: iceberg
claim: "Manifest files track the data files, with one row per data file holding its partition data and metrics."
url: "https://iceberg.apache.org/spec/#overview"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "Data files in snapshots are tracked by one or more manifest files that contain a row for each data file in the table, the file's partition data, an optional colocated deletion vector (v4), and its metrics."
answers: [IC-01]
---
