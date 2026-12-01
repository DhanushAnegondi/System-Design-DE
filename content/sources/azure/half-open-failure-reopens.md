---
id: azure--half-open-failure-reopens
tool: azure
claim: "A failure in half-open sends the breaker back to open."
url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
version: "unversioned"
fetched: 2026-11-27
quote: "If any request fails, the circuit breaker assumes that the fault is still present, so it reverts to the Open state."
answers: [P04]
---
