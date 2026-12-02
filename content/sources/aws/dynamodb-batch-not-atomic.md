---
id: aws--dynamodb-batch-not-atomic
tool: aws
claim: "Each put or delete in BatchWriteItem is atomic, the batch as a whole is not; failed operations come back as UnprocessedItems."
url: https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "The individual `PutItem` and `DeleteItem` operations specified in `BatchWriteItem` are atomic; however `BatchWriteItem` as a whole is not."
checked: "https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html"
answers: [F4]
---
