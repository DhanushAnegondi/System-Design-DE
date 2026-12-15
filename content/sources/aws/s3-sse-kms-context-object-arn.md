---
id: aws--s3-sse-kms-context-object-arn
tool: aws
claim: "Without an S3 Bucket Key, SSE-KMS uses the object ARN as the encryption context; with one, the bucket ARN."
url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html
version: "stable"
fetched: 2026-12-14
quote: "If you use SSE-KMS without enabling an S3 Bucket Key, the object ARN is used as the encryption context. [...] If you use SSE-KMS and enable an S3 Bucket Key, the bucket ARN is used as the encryption context."
answers: [P21]
---
