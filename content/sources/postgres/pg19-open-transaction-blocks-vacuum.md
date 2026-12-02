---
id: postgres--pg19-open-transaction-blocks-vacuum
tool: postgres
claim: "An open transaction stops vacuum removing recently dead tuples it may see."
url: https://www.postgresql.org/docs/19/runtime-config-client.html
version: "19"
fetched: 2026-11-29
quote: "an open transaction prevents vacuuming away recently-dead tuples that may be visible only to this transaction"
answers: []
---
