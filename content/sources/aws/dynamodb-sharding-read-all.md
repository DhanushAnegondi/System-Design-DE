---
id: aws--dynamodb-sharding-read-all
tool: aws
claim: "After write sharding, a full read must query every suffix and merge."
url: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-28
quote: 'to read all the items for a given day, you would have to query the items for all the suffixes and then merge the results.'
answers: [H1]
---
