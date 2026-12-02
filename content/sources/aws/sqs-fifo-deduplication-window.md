---
id: aws--sqs-fifo-deduplication-window
tool: aws
claim: "After a successful send with a deduplication ID, SQS FIFO accepts but does not deliver later sends with that ID for 5 minutes."
url: https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessage.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-27
quote: 'If a message with a particular MessageDeduplicationId is sent successfully, any messages sent with the same MessageDeduplicationId are accepted successfully but aren''t delivered during the 5-minute deduplication interval.'
answers: [P05]
---
