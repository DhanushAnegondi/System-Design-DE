---
id: postgres--unique-insert-waits-for-uncommitted
tool: postgres
claim: "An insert that meets an uncommitted row with the same unique key waits for that transaction to end."
url: https://www.postgresql.org/docs/19/index-unique-checks.html
version: "19"
fetched: 2026-11-26
quote: "If a conflicting row has been inserted by an as-yet-uncommitted transaction, the would-be inserter must wait to see if that transaction commits."
answers: []
---
