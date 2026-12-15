---
id: postgres--pg19-drop-partition-faster
tool: postgres
claim: "Dropping or detaching a partition is far faster than a bulk delete and avoids its VACUUM overhead."
url: https://www.postgresql.org/docs/19/ddl-partitioning.html
version: "19"
fetched: 2026-12-15
quote: "Dropping an individual partition using DROP TABLE, or doing ALTER TABLE DETACH PARTITION, is far faster than a bulk operation. These commands also entirely avoid the VACUUM overhead caused by a bulk DELETE."
answers: [G21]
---
