---
id: "dbt--snapshot-change-strategies"
tool: "dbt"
claim: "The timestamp strategy compares updated_at against the last stored version. The check strategy compares chosen column values."
url: "https://docs.getdbt.com/docs/build/snapshots"
version: "current"
fetched: 2026-12-14
quote: "dbt records a change only if the row's updated_at is more recent than the last snapshotted version."
answers: [M4]
---
