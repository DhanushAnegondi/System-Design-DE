---
id: postgres--pg16-merge-concurrent-insert
tool: postgres
claim: "If MERGE inserts while the same row is inserted concurrently under a unique index, it raises a uniqueness error."
url: "https://www.postgresql.org/docs/16/transaction-iso.html"
version: "16"
fetched: 2026-11-27
quote: "If MERGE attempts an INSERT and a unique index is present and a duplicate row is concurrently inserted, then a uniqueness violation error is raised"
answers: []
---
