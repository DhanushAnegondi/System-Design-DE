---
id: aws--exponential-backoff
tool: aws
claim: "In Step Functions retries, BackoffRate multiplies the retry interval after each attempt, MaxDelaySeconds can cap it and JitterStrategy can add jitter."
url: https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html
version: "unversioned"
fetched: 2026-11-27
quote: 'The multiplier by which the retry interval denoted by IntervalSeconds increases after each retry attempt. [...] sets the maximum value, in seconds, up to which a retry interval can increase. [...] A string that determines whether or not to include jitter in the wait times between consecutive retry attempts.'
answers: [P04]
---
