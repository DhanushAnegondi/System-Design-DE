---
id: postgres--synchronized-standby-slots
tool: postgres
claim: "Naming the standby's physical slot in synchronized_standby_slots on the primary keeps a logical consumer from getting ahead of the hot standby."
url: https://www.postgresql.org/docs/19/logicaldecoding-explanation.html
version: "19"
fetched: 2026-12-15
quote: "It's highly recommended that the said physical replication slot is named in synchronized_standby_slots list on the primary, to prevent the subscriber from consuming changes faster than the hot standby."
answers: []
---
