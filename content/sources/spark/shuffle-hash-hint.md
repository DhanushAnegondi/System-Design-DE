---
id: spark--shuffle-hash-hint
tool: spark
claim: "The SHUFFLE_HASH hint suggests shuffle hash join; with the hint on both sides the smaller side by statistics is built."
url: https://spark.apache.org/docs/latest/sql-ref-syntax-qry-select-hints.html
version: "4.3.0"
fetched: 2026-11-28
quote: "Suggests that Spark use shuffle hash join. If both sides have the shuffle hash hints, Spark chooses the smaller side (based on stats) as the build side."
answers: []
---
