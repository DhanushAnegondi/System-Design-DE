---
id: aws--msk-lag-metrics-absent
tool: aws
claim: "Amazon MSK emits consumer lag metrics only for a group that is STABLE or EMPTY, so they are missing while a group is unstable."
url: https://docs.aws.amazon.com/msk/latest/developerguide/consumer-lag.html
version: "unversioned (Amazon MSK Developer Guide)"
fetched: 2026-11-27
quote: "Consumer lag metrics are emitted only if a consumer group is in a STABLE or EMPTY state. [...] Consumer lag metrics are absent in the following scenarios: [...] If the consumer group is unstable."
answers: [P30]
---
