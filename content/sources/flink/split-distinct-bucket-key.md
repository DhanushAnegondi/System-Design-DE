---
id: flink--split-distinct-bucket-key
tool: flink
claim: "Split distinct aggregation buckets by a hash of the distinct key, 1024 buckets by default."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/dev/table/tuning/
version: "2.3"
fetched: 2026-11-27
quote: "The bucket key is calculated using HASH_CODE(distinct_key) % BUCKET_NUM. BUCKET_NUM is 1024 by default"
answers: [P14]
---
