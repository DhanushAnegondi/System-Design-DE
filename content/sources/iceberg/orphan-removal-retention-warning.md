---
id: iceberg--orphan-removal-retention-warning
tool: iceberg
claim: "Removing orphans with a retention shorter than the longest write can corrupt the table; the default is 3 days."
url: "https://iceberg.apache.org/docs/latest/maintenance/#delete-orphan-files"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "It is dangerous to remove orphan files with a retention interval shorter than the time expected for any write to complete because it might corrupt the table"
answers: [IC-18]
---
