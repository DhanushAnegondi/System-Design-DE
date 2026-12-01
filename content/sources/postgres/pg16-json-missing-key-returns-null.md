---
id: postgres--pg16-json-missing-key-returns-null
tool: postgres
claim: "The JSON field, element and path extraction operators return NULL instead of failing when the requested key or element does not exist."
url: https://www.postgresql.org/docs/16/functions-json.html
version: "16"
fetched: 2026-11-27
quote: "operators return NULL, rather than failing, if the JSON input does not have the right structure to match the request"
answers: [M8]
---
