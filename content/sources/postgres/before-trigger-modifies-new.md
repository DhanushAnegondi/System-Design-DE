---
id: postgres--before-trigger-modifies-new
tool: postgres
claim: "A row-level BEFORE trigger function can change the stored row by assigning to NEW and returning the modified NEW."
url: https://www.postgresql.org/docs/19/plpgsql-trigger.html#PLPGSQL-DML-TRIGGER
version: "19"
fetched: 2026-11-25
quote: "To alter the row to be stored, it is possible to replace single values directly in NEW and return the modified NEW"
answers: [PG-07]
---
