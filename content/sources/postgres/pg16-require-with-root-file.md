---
id: postgres--pg16-require-with-root-file
tool: postgres
claim: "sslmode=require only tries SSL, and verifies like verify-ca when a root CA file is present."
url: https://www.postgresql.org/docs/16/libpq-connect.html
version: "16"
fetched: 2026-11-28
quote: "only try an SSL connection. If a root CA file is present, verify the certificate in the same way as if verify-ca was specified"
answers: [P21]
---
