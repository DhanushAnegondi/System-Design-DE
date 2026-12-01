---
id: delta--restore-after-vacuum-fails
tool: delta
claim: "Restore fails for a version whose data files were removed by vacuum or by hand; with ignoreMissingFiles set, a partial restore is possible."
url: https://docs.delta.io/delta-utility/#restore-a-delta-table-to-an-earlier-state
version: "latest (unversioned page)"
fetched: 2026-11-27
quote: 'Restoring a table to an older version where the data files were deleted manually or by vacuum will fail. Restoring to this version partially is still possible if spark.sql.files.ignoreMissingFiles is set to true.'
answers: []
---
