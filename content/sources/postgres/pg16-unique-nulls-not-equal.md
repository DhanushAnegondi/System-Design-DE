---
id: postgres--pg16-unique-nulls-not-equal
tool: postgres
claim: "In PostgreSQL 16 a unique constraint does not treat two nulls as equal by default."
url: https://www.postgresql.org/docs/16/ddl-constraints.html#DDL-CONSTRAINTS-UNIQUE-CONSTRAINTS
version: "16"
fetched: 2026-11-26
quote: "By default, two null values are not considered equal in this comparison."
answers: [M1]
---
