---
id: postgres--pg16-rls-leakproof-first
tool: postgres
claim: "Leakproof functions may be applied ahead of the row security check."
url: "https://www.postgresql.org/docs/16/ddl-rowsecurity.html"
version: "16"
fetched: 2026-11-28
quote: "The only exceptions to this rule are leakproof functions, which are guaranteed to not leak information; the optimizer may choose to apply such functions ahead of the row-security check."
answers: [P23]
---
