---
id: aws--cloudwatch-logs-deletion-lag
tool: aws
claim: "CloudWatch Logs deletes log events typically up to 72 hours after their retention setting."
url: https://docs.aws.amazon.com/AmazonCloudWatchLogs/latest/APIReference/API_PutRetentionPolicy.html
version: "latest"
fetched: 2026-11-30
quote: "CloudWatch Logs doesn't immediately delete log events when they reach their retention setting. It typically takes up to 72 hours after that before log events are deleted, but in rare situations might take longer."
answers: []
---
