---
id: delta--action-remove-tombstone
tool: delta
claim: "A remove action records a removal timestamp so physical file deletion can happen lazily after a user-specified expiration threshold, allowing concurrent readers to finish."
url: https://github.com/delta-io/delta/blob/master/PROTOCOL.md#add-file-and-remove-file
version: "master (PROTOCOL.md, unversioned)"
fetched: 2026-11-26
quote: "The remove action includes a timestamp that indicates when the removal occurred. Physical deletion of physical files can happen lazily after some user-specified expiration time threshold."
answers: []
---
