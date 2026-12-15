---
id: parquet--bloom-filter-per-column-chunk
tool: parquet
claim: "A Parquet bloom filter covers one column chunk, inside the data file, so it can skip row groups but the file is still opened."
url: https://parquet.apache.org/docs/file-format/bloomfilter/
version: "latest, read 2026-12-14"
fetched: 2026-12-14
quote: "Each multi-block Bloom filter is required to work for only one column chunk."
answers: [P26]
---
