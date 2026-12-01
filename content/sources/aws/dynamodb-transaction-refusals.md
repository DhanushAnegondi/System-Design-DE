---
id: aws--dynamodb-transaction-refusals
tool: aws
claim: "TransactWriteItems can also be refused when it conflicts with an ongoing transaction on the same items, or for insufficient capacity, not only for a false condition; AWS SDKs do not retry a request rejected this way."
url: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-28
quote: 'When a `TransactWriteItems` request conflicts with an ongoing `TransactWriteItems` operation on one or more items in the `TransactWriteItems` request. In this case, the request fails with a `TransactionCanceledException`.'
answers: [H2]
---

Same page, same section: "When there is insufficient provisioned capacity for the transaction to be completed." and, under
transaction conflict handling: "If that request fails, AWS SDKs do not retry the request."
