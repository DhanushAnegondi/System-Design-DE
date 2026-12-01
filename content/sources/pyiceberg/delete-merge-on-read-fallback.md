---
id: pyiceberg--delete-merge-on-read-fallback
tool: pyiceberg
claim: "PyIceberg's Transaction.delete, which overwrite also calls, does not yet support merge on read: if the table asks for it, PyIceberg warns and uses copy-on-write."
url: https://py.iceberg.apache.org/reference/pyiceberg/table/#pyiceberg.table.Transaction.delete
version: "unversioned site, no version shown (latest PyPI release at fetch: 0.12.0)"
fetched: 2026-11-25
quote: "Merge on read is not yet supported, falling back to copy-on-write"
answers: [IC-13]
---
