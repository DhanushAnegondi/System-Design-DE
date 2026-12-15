---
id: feast--pit-event-at-or-before
tool: feast
claim: "Feast 0.69's point-in-time join takes feature rows whose event timestamp is at or before the entity row's timestamp (<=), so a row with the same timestamp as the label is joined."
url: https://github.com/feast-dev/feast/blob/v0.69.0/sdk/python/feast/infra/offline_stores/ibis.py
version: "0.69.0"
fetched: 2026-12-15
quote: "feature_table[k] == entity_table[v] for k, v in join_key_map.items() ] predicates.append( feature_table[timestamp_field] <= entity_table[event_timestamp_col], )"
answers: []
---
