---
id: postgres--logicalrep-update-old-key-or-tuple
tool: postgres
claim: "An Update message carries a key ('K') only if the update changed replica identity columns, and an old tuple ('O') only under REPLICA IDENTITY FULL; otherwise neither."
url: https://www.postgresql.org/docs/19/protocol-logicalrep-message-formats.html
version: "19"
fetched: 2026-12-15
quote: "Identifies the following TupleData submessage as a key. This field is optional and is only present if the update changed data in any of the column(s) that are part of the REPLICA IDENTITY index. Byte1('O') Identifies the following TupleData submessage as an old tuple. This field is optional and is only present if table in which the update happened has REPLICA IDENTITY set to FULL."
answers: []
---
