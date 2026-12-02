---
id: postgres--pg16-role-attributes-not-inherited
tool: postgres
claim: "Role attributes are not inherited through membership; a member with the SET option can still SET ROLE."
url: "https://www.postgresql.org/docs/16/sql-createrole.html"
version: "16"
fetched: 2026-11-28
quote: "The role attributes defined here are non-inheritable [...] Of course, if the membership grant has the SET option the member role would be able to SET ROLE"
answers: [P23]
---
