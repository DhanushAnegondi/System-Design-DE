---
id: postgres--logicalrep-delete-key-or-old
tool: postgres
claim: "A Delete message carries the key ('K') when the replica identity is an index, or the old tuple ('O') under REPLICA IDENTITY FULL."
url: https://www.postgresql.org/docs/19/protocol-logicalrep-message-formats.html
version: "19"
fetched: 2026-12-15
quote: "Identifies the following TupleData submessage as a key. This field is present if the table in which the delete has happened uses an index as REPLICA IDENTITY. Byte1('O') Identifies the following TupleData message as an old tuple. This field is present if the table in which the delete happened has REPLICA IDENTITY set to FULL."
answers: []
---
