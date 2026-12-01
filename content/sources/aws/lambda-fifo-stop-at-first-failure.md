---
id: aws--lambda-fifo-stop-at-first-failure
tool: aws
claim: "With partial batch responses on a FIFO queue, the function should stop at the first failure and return the failed and unprocessed messages."
url: https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-27
quote: 'your function should stop processing messages after the first failure and return all failed and unprocessed messages in batchItemFailures.'
answers: [P16]
---
