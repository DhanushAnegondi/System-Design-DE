---
id: kafka--transaction-max-timeout-default
tool: kafka
claim: "The broker's transaction.max.timeout.ms defaults to 15 minutes and caps client requests."
url: https://kafka.apache.org/44/configuration/broker-configs/
version: "4.4"
fetched: 2026-11-29
quote: "The maximum allowed timeout for transactions. If a client’s requested transaction time exceed this, then the broker will return an error [...] 900000 (15 minutes)"
answers: [C5]
---
