---
id: delta--s3-multi-driver-data-loss
tool: delta
claim: "Concurrent writes to one Delta table on S3 from several Spark drivers can lose data; the docs point to a multi-cluster setup for that case."
url: "https://docs.delta.io/delta-storage/#single-cluster-setup-default"
version: "latest"
fetched: 2026-12-14
quote: "Concurrent writes to the same Delta table on S3 storage from multiple Spark drivers can lead to data loss. For a multi-cluster solution, please see the Multi-cluster setup section below."
answers: []
---
