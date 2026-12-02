---
id: postgres--pg16-slot-resend-after-crash
tool: postgres
claim: "After a crash a logical slot can return to an earlier position, so recent changes are sent again."
url: https://www.postgresql.org/docs/16/logicaldecoding-explanation.html#LOGICALDECODING-REPLICATION-SLOTS
version: "16"
fetched: 2026-11-29
quote: "The current position of each slot is persisted only at checkpoint, so in the case of a crash the slot may return to an earlier LSN, which will then cause recent changes to be sent again when the server restarts."
answers: [H5]
---
