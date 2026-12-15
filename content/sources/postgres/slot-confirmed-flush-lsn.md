---
id: postgres--slot-confirmed-flush-lsn
tool: postgres
claim: "confirmed_flush_lsn is the LSN up to which a logical slot's consumer has confirmed receiving data; data of transactions committed before it is no longer available."
url: https://www.postgresql.org/docs/19/view-pg-replication-slots.html
version: "19"
fetched: 2026-12-14
quote: "The address (LSN) up to which the logical slot's consumer has confirmed receiving data. Data corresponding to the transactions committed before this LSN is not available anymore."
answers: []
---
