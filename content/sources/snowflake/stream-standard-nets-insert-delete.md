---
id: snowflake--stream-standard-nets-insert-delete
tool: snowflake
claim: "A standard stream gives the row-level net change: a row inserted and then deleted between two offsets does not appear."
url: https://docs.snowflake.com/en/user-guide/streams-intro
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-12-14
quote: "As a net effect, for example, a row that is inserted and then deleted between two transactional points of time in a table is removed in the delta (i.e. is not returned when the stream is queried)."
answers: []
---
