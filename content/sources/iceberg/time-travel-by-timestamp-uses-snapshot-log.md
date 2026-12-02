---
id: iceberg--time-travel-by-timestamp-uses-snapshot-log
tool: iceberg
claim: "Point-in-time queries should resolve the timestamp through the snapshot-log metadata."
url: "https://iceberg.apache.org/spec/#point-in-time-reads-time-travel"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "When processing point in time queries implementations should use \"snapshot-log\" metadata to lookup the table state at the given point in time."
answers: [IC-12]
---
