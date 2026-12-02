---
id: postgres--default-privileges-by-creator
tool: postgres
claim: "New objects take only the default privileges of the role that creates them, not those of roles it is a member of."
url: https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html
version: "current"
fetched: 2026-11-30
quote: "new object permissions are only affected by the default privileges of the current role, and are not inherited from any roles in which the current role is a member"
checked: "https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html"
answers: []
---
