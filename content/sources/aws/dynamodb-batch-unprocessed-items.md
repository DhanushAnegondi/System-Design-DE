---
id: aws--dynamodb-batch-unprocessed-items
tool: aws
claim: "BatchWriteItem returns operations that fail on throughput or an internal error as UnprocessedItems, for the caller to resend."
url: https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "fail because the table's provisioned throughput is exceeded or an internal processing failure occurs, the failed operations are returned in the UnprocessedItems response parameter."
checked: "https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html"
answers: [F4]
---
