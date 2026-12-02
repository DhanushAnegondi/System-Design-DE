---
id: postgres--pg16-view-rows-need-barrier
tool: postgres
claim: "A view hides columns, but not rows reliably unless it has security_barrier."
url: "https://www.postgresql.org/docs/16/rules-privileges.html"
version: "16"
fetched: 2026-11-28
quote: "while views can be used to hide the contents of certain columns using the technique shown above, they cannot be used to reliably conceal the data in unseen rows unless the security_barrier flag has been set."
answers: [P23]
---
