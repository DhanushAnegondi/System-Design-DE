---
id: postgres--pg19-updater-ignores-deleted-row
tool: postgres
claim: "If the first updater commits, the second ignores a deleted row or applies to the updated version."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "If the first updater commits, the second updater will ignore the row if the first updater deleted it, otherwise it will attempt to apply its operation to the updated version of the row."
answers: []
---
