---
id: aws--kms-s3-request-per-object
tool: aws
claim: "Each upload or download of an SSE-KMS object makes a KMS request."
url: https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html
version: "stable"
fetched: 2026-11-27
quote: "Each time you upload or download an S3 object that's encrypted with SSE-KMS, Amazon S3 makes a `GenerateDataKey` (for uploads) or `Decrypt` (for downloads) request to AWS KMS on your behalf."
answers: [P21]
---
