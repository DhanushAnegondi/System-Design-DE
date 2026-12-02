---
id: postgres--pg16-hash-memory-limit
tool: postgres
claim: "work_mem is the base amount; the hash limit is work_mem times hash_mem_multiplier (default 2.0)."
url: https://www.postgresql.org/docs/16/runtime-config-resource.html
version: "16"
fetched: 2026-11-29
quote: "Sets the base maximum amount of memory to be used by a query operation (such as a sort or hash table) before writing to temporary disk files. [...] The memory limit for a hash table is computed by multiplying work_mem by hash_mem_multiplier. [...] The default value is 2.0, which makes hash-based operations use twice the usual work_mem base amount."
answers: []
---
