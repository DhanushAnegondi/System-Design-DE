---
id: aws--s3-concurrent-put-latest-wins
tool: aws
claim: "S3 does no object locking for concurrent writers; of two simultaneous PUTs to a key the latest timestamp wins."
url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html
version: "latest, read 2026-11-28"
fetched: 2026-11-28
quote: "Amazon S3 does not support object locking for concurrent writers. If two PUT requests are simultaneously made to the same key, the request with the latest timestamp wins."
answers: []
---
