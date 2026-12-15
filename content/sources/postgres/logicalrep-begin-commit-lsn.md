---
id: postgres--logicalrep-begin-commit-lsn
tool: postgres
claim: "The Begin message carries the final LSN of the transaction; the Commit message carries the commit LSN and the end LSN of the transaction."
url: https://www.postgresql.org/docs/19/protocol-logicalrep-message-formats.html
version: "19"
fetched: 2026-12-15
quote: "Identifies the message as a begin message. Int64 (XLogRecPtr) The final LSN of the transaction. ... Identifies the message as a commit message. Int8(0) Flags; currently unused. Int64 (XLogRecPtr) The LSN of the commit. Int64 (XLogRecPtr) The end LSN of the transaction."
answers: []
---
