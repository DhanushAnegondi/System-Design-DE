---
id: postgres--trigger-stamps-current-timestamp
tool: postgres
claim: "The PL/pgSQL docs example that stamps a row with current_timestamp is wired as a BEFORE INSERT OR UPDATE row trigger."
url: https://www.postgresql.org/docs/19/plpgsql-trigger.html#PLPGSQL-DML-TRIGGER
version: "19"
fetched: 2026-11-25
quote: "CREATE TRIGGER emp_stamp BEFORE INSERT OR UPDATE ON emp FOR EACH ROW EXECUTE FUNCTION emp_stamp();"
answers: [PG-07]
---
