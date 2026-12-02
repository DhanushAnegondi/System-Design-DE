---
id: iceberg--spark-delete-rewrites-affected-files
tool: iceberg
claim: "In Spark, a delete matching whole partitions is metadata only, otherwise only affected data files are rewritten."
url: "https://iceberg.apache.org/docs/latest/spark-writes/#delete-from"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "If the delete filter matches entire partitions of the table, Iceberg will perform a metadata-only delete. If the filter matches individual rows of a table, then Iceberg will rewrite only the affected data files."
answers: [IC-13]
---
