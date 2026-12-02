---
id: parquet--large-row-groups-recommended
tool: parquet
claim: "The Parquet project recommends 512 MB to 1 GB row groups, with HDFS blocks sized to match."
url: https://parquet.apache.org/docs/file-format/configurations/
version: "latest, read 2026-11-28"
fetched: 2026-11-28
quote: "We recommend large row groups (512MB - 1GB). Since an entire row group might need to be read, we want it to completely fit on one HDFS block."
answers: []
---
