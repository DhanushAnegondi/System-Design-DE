---
id: iceberg--orphan-files-causes
tool: iceberg
claim: "Failed tasks or jobs can leave unreferenced files that snapshot expiration may not delete."
url: "https://iceberg.apache.org/docs/latest/maintenance/#delete-orphan-files"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "task or job failures can leave files that are not referenced by table metadata, and in some cases normal snapshot expiration may not be able to determine a file is no longer needed"
answers: [IC-18]
---
