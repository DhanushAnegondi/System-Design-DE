---
id: postgres--pg16-hostssl-needs-ssl-on
tool: postgres
claim: "Without SSL support and the ssl parameter a hostssl record is ignored."
url: https://www.postgresql.org/docs/16/auth-pg-hba-conf.html
version: "16"
fetched: 2026-11-27
quote: "SSL must be enabled by setting the ssl configuration parameter [...] Otherwise, the hostssl record is ignored except for logging a warning"
answers: [P21]
---
