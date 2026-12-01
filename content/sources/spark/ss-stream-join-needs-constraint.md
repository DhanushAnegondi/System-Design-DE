---
id: spark--ss-stream-join-needs-constraint
tool: spark
claim: "Bounded join state needs conditions that stop very old inputs matching."
url: https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html
version: "latest"
fetched: 2026-11-29
quote: "To avoid unbounded state, you have to define additional join conditions such that indefinitely old inputs cannot match with future inputs [...] Join on event-time windows"
answers: [C6]
---
