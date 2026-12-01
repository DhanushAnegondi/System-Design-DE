---
id: snowflake--schema-clone-child-grants
tool: snowflake
claim: "A schema clone inherits grants on the cloned child objects, not the grants on the schema itself."
url: https://docs.snowflake.com/en/user-guide/object-clone
version: "latest"
fetched: 2026-11-30
quote: "If the source object is a database or schema, the clone inherits all granted privileges on the clones of all child objects contained in the source object [...] The clone of the container itself (database or schema) doesn't inherit the privileges granted on the source container."
answers: []
---
