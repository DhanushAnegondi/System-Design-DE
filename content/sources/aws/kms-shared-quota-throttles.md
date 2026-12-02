---
id: aws--kms-shared-quota-throttles
tool: aws
claim: "KMS throttles above a quota; the default shared symmetric cryptographic quota is 10,000, 20,000 or 100,000 requests per second by Region, adjustable."
url: https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html#rps-table
version: "stable"
fetched: 2026-11-27
quote: "All AWS KMS request quotas are adjustable, except for the AWS CloudHSM key store request quota. [...] These shared quotas vary with the AWS Region and the type of KMS key used in the request. Each quota is calculated separately. [...] 10,000 (shared) [...] 20,000 (shared) in the following Regions: [...] 100,000 (shared) in the following Regions:"
answers: [P21]
---
