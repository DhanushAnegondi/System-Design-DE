---
id: aws--outbox-duplicates-idempotent
tool: aws
claim: "The relay may send duplicates, so the consumer should be idempotent."
url: https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html
version: "stable"
fetched: 2026-11-28
quote: "The events processing service might send out duplicate messages or events, so we recommend that you make the consuming service idempotent by tracking the processed messages."
answers: [H5]
---
