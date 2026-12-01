---
id: iceberg--expiry-file-deletion-rule
tool: iceberg
claim: "A file may be deleted once the snapshot that deleted it is expired and no remaining snapshot keeps it live."
url: "https://iceberg.apache.org/spec/#deleting-files"
version: "latest (1.12.0); spec format versions 1-3 adopted, 4 in development"
fetched: 2026-11-25
quote: "A file may be deleted from the file system when the snapshot in which it was deleted is garbage collected, assuming that the file is not live in any remaining snapshot"
answers: [IC-14]
---
