---
id: aws--kinesis-putrecords-no-ordering
tool: aws
claim: "Kinesis PutRecords does not guarantee record ordering; AWS says to use PutRecord and the same shard when order matters."
url: https://docs.aws.amazon.com/kinesis/latest/APIReference/API_PutRecords.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-27
quote: 'PutRecords doesn''t guarantee the ordering of records. If you need to read records in the same order they are written to the stream, use PutRecord instead of PutRecords, and write to the same shard.'
answers: [P16]
---
