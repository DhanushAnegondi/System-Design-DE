---
id: aws--dynamodb-conditional-put-no-overwrite
tool: aws
claim: "A DynamoDB put conditioned on attribute_not_exists is rejected when an item with that key already exists."
url: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-27
quote: 'when an item with that key already exists, the condition is false and DynamoDB rejects the write, which prevents an overwrite.'
answers: [P05]
---
