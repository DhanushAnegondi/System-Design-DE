---
id: aws--breaker-do-not-extend-expiry
tool: aws
claim: "Later calls should not keep moving the expiration timeout."
url: https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/circuit-breaker.html
version: "unversioned"
fetched: 2026-11-27
quote: "Your implementation should ensure that subsequent calls do not move the expiration timeout endlessly."
answers: [P04]
---
