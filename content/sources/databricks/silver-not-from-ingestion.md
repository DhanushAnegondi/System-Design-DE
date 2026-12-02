---
id: databricks--silver-not-from-ingestion
tool: databricks
claim: "Databricks advises against writing from ingestion straight into silver, because source schema changes or corrupt records would cause failures."
url: https://docs.databricks.com/aws/en/lakehouse/medallion#build-silver-tables-from-the-bronze-layer
version: "unversioned site (page last updated 2026-11-19)"
fetched: 2026-11-27
quote: "Databricks does not recommend writing to silver tables directly from ingestion. If you write directly from ingestion, you'll introduce failures due to schema changes or corrupt records in data sources."
answers: [M6]
---
