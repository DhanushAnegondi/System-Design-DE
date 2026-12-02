---
id: aws--athena-sort-instead-of-hour
tool: aws
claim: "For day-span queries AWS says to sort by timestamp instead of partitioning by hour."
url: "https://docs.aws.amazon.com/athena/latest/ug/performance-tuning-data-optimization-techniques.html"
version: "stable"
fetched: 2026-11-28
quote: "if your queries look at time spans of days, don't partition by hour, even if some queries filter to that level."
answers: [P25]
---
