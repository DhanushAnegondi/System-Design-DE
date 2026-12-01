---
id: postgres--pg16-toast-pulled-if-selected
tool: postgres
claim: "Large out-of-line values are fetched only if selected."
url: "https://www.postgresql.org/docs/16/storage-toast.html"
version: "16"
fetched: 2026-11-28
quote: "The big values of TOASTed attributes will only be pulled out (if selected at all) at the time the result set is sent to the client."
answers: [P25]
---
