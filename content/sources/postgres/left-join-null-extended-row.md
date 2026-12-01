---
id: postgres--left-join-null-extended-row
tool: postgres
claim: "A left outer join keeps every left row; one with no match gets null values in the right columns."
url: https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-JOIN
version: "19 (current)"
fetched: 2026-11-26
quote: 'for each row in T1 that does not satisfy the join condition with any row in T2, a joined row is added with null values in columns of T2.'
answers: []
---
