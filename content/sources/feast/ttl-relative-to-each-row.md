---
id: feast--ttl-relative-to-each-row
tool: feast
claim: "Feast scans back from each entity row's timestamp up to the TTL; the TTL is relative to that row, not to the query time."
url: https://docs.feast.dev/getting-started/concepts/point-in-time-joins
version: "0.69"
fetched: 2026-12-14
quote: "Feast will scan backward in time from the entity dataframe timestamp up to a maximum of the TTL time specified. Please note that the TTL time is relative to each timestamp within the entity dataframe. TTL is not relative to the current point in time (when you run the query)."
answers: []
---
