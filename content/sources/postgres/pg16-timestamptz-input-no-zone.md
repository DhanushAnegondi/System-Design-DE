---
id: postgres--pg16-timestamptz-input-no-zone
tool: postgres
claim: "A timestamp with time zone input with no zone stated is read in the zone of the TimeZone parameter."
url: https://www.postgresql.org/docs/16/datatype-datetime.html
version: "PostgreSQL 16"
fetched: 2026-11-30
quote: "If no time zone is stated in the input string, then it is assumed to be in the time zone indicated by the system's TimeZone parameter"
checked: "https://www.postgresql.org/docs/16/datatype-datetime.html"
answers: [J2]
---
