---
id: postgres--pg16-pgcrypto-runs-in-server
tool: postgres
claim: "pgcrypto runs inside the server, so its data and keys travel between client and server in clear text."
url: https://www.postgresql.org/docs/16/pgcrypto.html
version: "16"
fetched: 2026-12-14
quote: "All pgcrypto functions run inside the database server. That means that all the data and passwords move between pgcrypto and client applications in clear text."
answers: [P22]
---
