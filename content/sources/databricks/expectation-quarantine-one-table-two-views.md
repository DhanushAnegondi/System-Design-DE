---
id: databricks--expectation-quarantine-one-table-two-views
tool: databricks
claim: "The documented quarantine pattern builds a private streaming table with an is_quarantined column and valid and invalid views over it."
url: https://docs.databricks.com/aws/en/ldp/expectation-patterns#quarantine-invalid-records
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "CREATE TEMPORARY VIEW valid_trips_data AS SELECT * FROM trips_data_quarantine WHERE is_quarantined=FALSE"
checked: "https://docs.databricks.com/aws/en/ldp/expectation-patterns"
answers: [F2]
---
