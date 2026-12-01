---
id: delta--mvcc-keeps-multiple-copies
tool: delta
claim: "Delta Lake implements transactions with multi-version concurrency control (MVCC), retaining multiple copies of data files instead of replacing files in place on updates or deletes."
url: https://github.com/delta-io/delta/blob/master/PROTOCOL.md#overview
version: "master (PROTOCOL.md, unversioned)"
fetched: 2026-11-26
quote: "As a table changes, Delta's MVCC algorithm keeps multiple copies of the data around rather than immediately replacing files that contain records that are being updated or removed."
answers: []
---
