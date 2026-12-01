---
id: pyiceberg--delete-drops-whole-file
tool: pyiceberg
claim: "When every row of a file matches a delete predicate, PyIceberg drops the whole file without reading its contents."
url: https://py.iceberg.apache.org/api/#write-to-a-table
version: "unversioned site, no version shown (latest PyPI release at fetch: 0.12.0)"
fetched: 2026-11-25
quote: "the whole Parquet file will be dropped without checking it contents, since from the Iceberg metadata PyIceberg can derive that all the content in the file matches the predicate."
answers: [IC-13]
---
