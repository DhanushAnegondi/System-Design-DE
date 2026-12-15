---
id: feast--dynamodb-online-write-batch-writer
tool: feast
claim: "Feast 0.69's DynamoDB online store writes feature rows through a DynamoDB batch writer, without comparing the stored event timestamp."
url: https://github.com/feast-dev/feast/blob/v0.69.0/sdk/python/feast/infra/online_stores/dynamodb.py
version: "0.69.0"
fetched: 2026-12-15
quote: 'with table_instance.batch_writer(overwrite_by_pkeys=["entity_id"]) as batch: for entity_key, features, timestamp, created_ts in data: batch.put_item('
answers: []
---
