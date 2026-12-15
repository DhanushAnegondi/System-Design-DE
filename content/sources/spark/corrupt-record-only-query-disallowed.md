---
id: spark--corrupt-record-only-query-disallowed
tool: spark
claim: "A query on raw JSON or CSV that references only the corrupt-record column is refused; cache or save the parsed rows, then run it."
url: https://spark.apache.org/docs/latest/sql-migration-guide.html
version: "4.x latest"
fetched: 2026-12-14
quote: "Since Spark 2.3, the queries from raw JSON/CSV files are disallowed when the referenced columns only include the internal corrupt record column (named _corrupt_record by default). [...] Instead, you can cache or save the parsed results and then send the same query."
answers: [A0]
---
