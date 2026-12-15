---
id: postgres--pg16-parent-policies-apply-to-children
tool: postgres
claim: "A query through the parent applies the parent's row security policies to child rows; a child's own policies apply only when it is named directly."
url: https://www.postgresql.org/docs/16/ddl-inherit.html
version: "16"
fetched: 2026-12-14
quote: "the parent table's row security policies (see Section 5.8) are applied to rows coming from child tables during an inherited query. A child table's policies, if any, are applied only when it is the table explicitly named in the query"
answers: [P23]
---
