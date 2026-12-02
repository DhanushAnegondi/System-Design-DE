---
id: kafka--partitions-map-areas-limit
tool: kafka
claim: "50000 partitions on one broker means 100000 map areas and a likely crash with the default vm.max_map_count."
url: https://kafka.apache.org/44/operations/hardware-and-os/
version: "4.4"
fetched: 2026-11-28
quote: "creating 50000 partitions on a broker will result allocation of 100000 map areas and likely cause broker crash with OutOfMemoryError (Map failed) on a system with default vm.max_map_count."
answers: []
---
