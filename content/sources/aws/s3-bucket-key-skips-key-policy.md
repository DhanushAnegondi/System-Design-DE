---
id: aws--s3-bucket-key-skips-key-policy
tool: aws
claim: "Requests served from a cached S3 Bucket Key do not call KMS or check the KMS key policy."
url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html
version: "stable"
fetched: 2026-12-14
quote: "By design, subsequent requests that take advantage of this bucket-level key do not result in AWS KMS API requests or validate access against the AWS KMS key policy."
answers: [P21]
---
