---
id: postgres--timestamptz-compared-in-utc
tool: postgres
claim: "When a timestamp without time zone is compared with a timestamp with time zone, the former is assumed to be in the zone set by TimeZone and is rotated to UTC for the comparison."
url: https://www.postgresql.org/docs/19/functions-datetime.html#FUNCTIONS-DATETIME
version: "19"
fetched: 2026-11-25
quote: "the former value is assumed to be given in the time zone specified by the TimeZone configuration parameter, and is rotated to UTC for comparison to the latter value (which is already in UTC internally)."
answers: [PG-01]
---
