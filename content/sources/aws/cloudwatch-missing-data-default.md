---
id: aws--cloudwatch-missing-data-default
tool: aws
claim: "A CloudWatch alarm can treat missing data points as breaching, and by default treats them as missing."
url: https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarms-and-missing-data.html
version: "unversioned (Amazon CloudWatch User Guide)"
fetched: 2026-11-27
quote: "if you are creating an application rollback alarm using a metric that continually reports data, you might want to treat missing data points as breaching, because it might indicate that something is wrong. [...] The default behavior is missing."
answers: [P30]
---
