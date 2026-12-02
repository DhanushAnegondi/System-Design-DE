---
id: aws--glue-broadcast-join-no-shuffle
tool: aws
claim: "A broadcast hash join does not require shuffling and applies when joining a small table to a large one."
url: https://docs.aws.amazon.com/prescriptive-guidance/latest/tuning-aws-glue-for-apache-spark/optimize-shuffles.html
version: "unversioned page"
fetched: 2026-11-28
quote: "A broadcast hash join doesn't require shuffling, and it can require less processing than a shuffle join. However, it's applicable only when joining a small table to a large one."
answers: []
---
