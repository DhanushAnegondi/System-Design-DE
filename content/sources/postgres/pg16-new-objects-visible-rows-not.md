---
id: postgres--pg16-new-objects-visible-rows-not
tool: postgres
claim: "Catalog lookups ignore the transaction's isolation level, so a Repeatable Read transaction sees a newly created table but not its rows."
url: https://www.postgresql.org/docs/16/mvcc-caveats.html
version: "16"
fetched: 2026-12-14
quote: "newly created database objects such as tables are visible to concurrent Repeatable Read and Serializable transactions, even though the rows they contain are not."
answers: [P11]
---
