---
id: postgres--logical-slot-once-and-resend
tool: postgres
claim: "A logical slot normally emits each change once, but after a crash recent changes can be sent again."
url: https://www.postgresql.org/docs/19/logicaldecoding-explanation.html
version: "19"
fetched: 2026-11-27
quote: "A logical slot will emit each change just once in normal operation. The current position of each slot is persisted only at checkpoint, so in the case of a crash the slot might return to an earlier LSN, which will then cause recent changes to be sent again when the server restarts."
answers: []
---
