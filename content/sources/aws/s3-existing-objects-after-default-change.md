---
id: aws--s3-existing-objects-after-default-change
tool: aws
claim: "Changing a bucket default to SSE-KMS leaves existing objects unchanged."
url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/specifying-kms-encryption.html
version: "stable"
fetched: 2026-11-27
quote: "When you change the default encryption configuration of your bucket to SSE-KMS, the encryption type of the existing Amazon S3 objects in the bucket is not changed. To change the encryption type of your pre-existing objects after updating the default encryption configuration to SSE-KMS, you can use Amazon S3 Batch Operations."
answers: [P21]
---
