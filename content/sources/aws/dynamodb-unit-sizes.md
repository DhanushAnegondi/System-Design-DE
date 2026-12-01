---
id: aws--dynamodb-unit-sizes
tool: aws
claim: "A read unit covers an item up to 4 KB (one strong or two eventual reads a second); a write unit one write a second up to 1 KB."
url: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-28
quote: 'One read unit represents one strongly consistent read operation per second, or two eventually consistent read operations per second, for an item up to 4 KB in size. One write unit represents one write operation per second for an item up to 1 KB in size.'
answers: [H1,H2]
---
