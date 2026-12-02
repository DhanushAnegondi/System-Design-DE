---
id: postgres--pg16-view-rls-owner-policies
tool: postgres
claim: "By default a view applies the view owner's row policies to its base tables."
url: "https://www.postgresql.org/docs/16/sql-createview.html"
version: "16"
fetched: 2026-11-28
quote: "If any of the underlying base relations has row-level security enabled, then by default, the row-level security policies of the view owner are applied"
answers: [P23]
---
