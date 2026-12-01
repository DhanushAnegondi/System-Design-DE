---
id: spark--ss-shuffle-partitions-fixed
tool: spark
claim: "Some settings, such as spark.sql.shuffle.partitions, cannot change after the query has run without a new checkpoint."
url: https://spark.apache.org/docs/latest/streaming/additional-information.html
version: "4.3.0"
fetched: 2026-11-29
quote: "Several configurations are not modifiable after the query has run. To change them, discard the checkpoint and start a new query. These configurations include: spark.sql.shuffle.partitions"
answers: []
---
