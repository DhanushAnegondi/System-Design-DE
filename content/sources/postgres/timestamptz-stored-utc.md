---
id: postgres--timestamptz-stored-utc
tool: postgres
claim: "A timestamp with time zone value is stored internally as UTC, and the stated or assumed input time zone is not retained."
url: https://www.postgresql.org/docs/19/datatype-datetime.html#DATATYPE-DATETIME-INPUT-TIME-STAMPS
version: "19"
fetched: 2026-11-25
quote: "In either case, the value is stored internally as UTC. The originally stated or assumed time zone is not retained and cannot be retrieved later."
answers: [PG-01]
---
