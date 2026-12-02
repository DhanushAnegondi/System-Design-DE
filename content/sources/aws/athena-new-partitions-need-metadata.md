---
id: aws--athena-new-partitions-need-metadata
tool: aws
claim: "Partitions added on storage must be added to the catalog before Athena can query them."
url: "https://docs.aws.amazon.com/athena/latest/ug/msck-repair-table.html"
version: "stable"
fetched: 2026-11-28
quote: "run MSCK REPAIR TABLE so that you can query the data in the new partitions from Athena."
answers: [P25]
---
