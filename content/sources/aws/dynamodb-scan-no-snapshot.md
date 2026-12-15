---
id: aws--dynamodb-scan-no-snapshot
tool: aws
claim: "A DynamoDB Scan does not read one consistent snapshot of the table, even with ConsistentRead set to true."
url: https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_Scan.html
version: "unversioned site (AWS documentation)"
fetched: 2026-12-14
quote: 'DynamoDB does not provide snapshot isolation for a scan operation when the ConsistentRead parameter is set to true. Thus, a DynamoDB scan operation does not guarantee that all reads in a scan see a consistent snapshot of the table when the scan operation was requested.'
answers: [H2]
---
