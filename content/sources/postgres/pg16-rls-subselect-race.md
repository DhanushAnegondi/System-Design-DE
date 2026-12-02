---
id: postgres--pg16-rls-subselect-race
tool: postgres
claim: "Policies that read other tables can have race conditions."
url: "https://www.postgresql.org/docs/16/ddl-rowsecurity.html"
version: "16"
fetched: 2026-11-28
quote: "Be aware however that such accesses can create race conditions that could allow information leakage if care is not taken."
answers: [P23]
---
