---
id: postgres--publication-no-identity-update-error
tool: postgres
claim: "A table whose replica identity is DEFAULT without a primary key cannot take UPDATE or DELETE while it is in a publication that replicates them; such statements fail on the publisher, while INSERT still works."
url: https://www.postgresql.org/docs/19/logical-replication-publication.html
version: "19"
fetched: 2026-12-14
quote: "Tables with a replica identity defined as NOTHING, DEFAULT without a primary key, or USING INDEX with a dropped index, cannot support UPDATE or DELETE operations when included in a publication replicating these actions. Attempting such operations will result in an error on the publisher. INSERT operations can proceed regardless of any replica identity."
answers: []
---
