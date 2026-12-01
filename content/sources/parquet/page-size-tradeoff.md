---
id: parquet--page-size-tradeoff
tool: parquet
claim: "Small pages suit point lookups; large pages need less metadata."
url: https://parquet.apache.org/docs/file-format/configurations/
version: "latest, read 2026-11-28"
fetched: 2026-11-28
quote: "Small pages are better for point lookups, because a reader decompresses and decodes less data to read one value. Large pages need less metadata"
answers: []
---
