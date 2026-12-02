---
id: postgres--sequence-gaps-on-conflict
tool: postgres
claim: "ON CONFLICT consumes sequence values even for rows it does not insert."
url: https://www.postgresql.org/docs/16/functions-sequence.html
version: "16"
fetched: 2026-11-26
quote: "will compute the to-be-inserted tuple, including doing any required nextval calls, before detecting any conflict"
answers: [M3]
---
