---
id: aws--s3-noncurrent-days-midnight-utc
tool: aws
claim: "S3 adds the noncurrent days to the successor version's creation time and rounds up to the next midnight UTC."
url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/intro-lifecycle-rules.html
version: "current"
fetched: 2026-11-30
quote: "Amazon S3 calculates the time by adding the number of days specified in the rule to the time when the new successor version of the object is created and rounding up the resulting time to the next day at midnight UTC."
checked: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/intro-lifecycle-rules.html"
answers: []
---
