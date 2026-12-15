---
id: delta--catalog-managed-commits
tool: delta
claim: "Delta tables are filesystem-managed by default: each commit is a JSON file in _delta_log that readers find by listing. With the catalogManaged feature, readers must ask the catalog for recent commits, which may not be published yet."
url: https://docs.delta.io/kernel/rust/catalog_managed/overview.html
version: "unversioned site (Delta Kernel Rust documentation)"
fetched: 2026-12-14
quote: "By default, Delta tables are filesystem-managed: every commit is written directly to _delta_log/ as a JSON file, and readers discover table state by listing that directory. [...] Readers must contact the catalog to discover recent (possibly unpublished) commits."
answers: [A3, A5]
---
