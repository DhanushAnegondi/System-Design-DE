---
id: postgres--pg19-xmax-nonzero-visible
tool: postgres
claim: "A visible row version can have a nonzero xmax."
url: https://www.postgresql.org/docs/19/ddl-system-columns.html
version: "19"
fetched: 2026-11-29
quote: "It is possible for this column to be nonzero in a visible row version. That usually indicates that the deleting transaction hasn't committed yet"
answers: []
---
