---
id: azure--throttling-retry-after
tool: azure
claim: "A service that rejects a request because of throttling should send Retry-After so the client can choose how to retry."
url: https://learn.microsoft.com/en-us/azure/architecture/patterns/throttling
version: "stable"
fetched: 2026-11-29
quote: "Return a status code that tells the client when a temporary rejection is the result of throttling [...] Include a `Retry-After` HTTP header so that the client can pick a retry strategy."
answers: [H5]
---
