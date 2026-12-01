---
id: postgres--pg16-toast-threshold
tool: postgres
claim: "TOAST acts only on rows wider than about 2 kB."
url: "https://www.postgresql.org/docs/16/storage-toast.html"
version: "16"
fetched: 2026-11-28
quote: "The TOAST management code is triggered only when a row value to be stored in a table is wider than TOAST_TUPLE_THRESHOLD bytes (normally 2 kB)."
answers: [P25]
---
