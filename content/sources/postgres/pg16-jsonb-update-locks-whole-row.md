---
id: postgres--pg16-jsonb-update-locks-whole-row
tool: postgres
claim: "Any update to a row holding a large JSON document locks the whole row."
url: https://www.postgresql.org/docs/16/datatype-json.html#JSON-DOC-DESIGN
version: "16"
fetched: 2026-11-27
quote: "keep in mind that any update acquires a row-level lock on the whole row."
answers: [M8]
---
