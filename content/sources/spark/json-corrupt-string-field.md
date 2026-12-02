---
id: spark--json-corrupt-string-field
tool: spark
claim: "Spark keeps the malformed JSON text only when a user-defined schema has the corrupt-record string field; without it the record stays with malformed fields set to null."
url: https://spark.apache.org/docs/latest/sql-data-sources-json.html
version: "4.x latest"
fetched: 2026-11-28
quote: "If a schema does not have the field, the corrupt record is still retained with its malformed fields set to null, but the malformed string is not available."
answers: []
---
