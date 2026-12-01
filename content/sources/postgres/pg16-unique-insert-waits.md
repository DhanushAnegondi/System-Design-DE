---
id: postgres--pg16-unique-insert-waits
tool: postgres
claim: "An insert of a key that an open transaction inserted waits for that transaction to end."
url: "https://www.postgresql.org/docs/16/index-unique-checks.html"
version: "16"
fetched: 2026-11-28
quote: "If a conflicting row has been inserted by an as-yet-uncommitted transaction, the would-be inserter must wait to see if that transaction commits."
answers: [P25]
---
