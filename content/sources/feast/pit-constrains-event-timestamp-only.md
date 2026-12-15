---
id: feast--pit-constrains-event-timestamp-only
tool: feast
claim: "By default Feast's point-in-time join constrains only the event timestamp; the created timestamp only breaks ties."
url: https://docs.feast.dev/getting-started/concepts/point-in-time-joins
version: "0.69"
fetched: 2026-12-14
quote: "By default, point-in-time joins only constrain the feature's event timestamp. If a data source also has a created_timestamp_column, it is used to deduplicate rows that share an event timestamp (the row with the highest created timestamp wins), but it is not otherwise filtered."
answers: []
---
