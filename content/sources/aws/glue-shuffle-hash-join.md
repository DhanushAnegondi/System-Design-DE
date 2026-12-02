---
id: aws--glue-shuffle-hash-join
tool: aws
claim: "A shuffle hash join does not sort and suits small tables that fit in executor memory."
url: https://docs.aws.amazon.com/prescriptive-guidance/latest/tuning-aws-glue-for-apache-spark/optimize-shuffles.html
version: "unversioned page"
fetched: 2026-11-28
quote: "The shuffle hash join joins two tables without sorting and distributes the join between the two tables. It's suitable for joins of small tables that can be stored in the Spark executor's memory."
answers: []
---
