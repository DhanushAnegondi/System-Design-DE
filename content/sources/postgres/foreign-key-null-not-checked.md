---
id: postgres--foreign-key-null-not-checked
tool: postgres
claim: "A referencing row with a null foreign key column normally passes the constraint."
url: https://www.postgresql.org/docs/16/ddl-constraints.html#DDL-CONSTRAINTS-FK
version: "16"
fetched: 2026-11-26
quote: "a referencing row need not satisfy the foreign key constraint if any of its referencing columns are null."
answers: [M0]
---
