---
id: "opensearch--snapshots-copy-lucene-files"
tool: "opensearch"
claim: "OpenSearch snapshots keep the Lucene commit files for each shard and share files across incremental snapshots."
url: "https://docs.opensearch.org/latest/tuning-your-cluster/availability-and-recovery/snapshots/snapshot-restore/"
version: "latest"
fetched: 2026-12-14
quote: "Before snapshotting a shard, OpenSearch flushes it and then copies the files of the resulting Lucene commit."
answers: [G7]
---
