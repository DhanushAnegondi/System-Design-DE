---
id: kafka--linger-waits-or-batch-full
tool: kafka
claim: "The Java producer's linger.ms defaults to 5: it waits up to that long or until batch.size is reached before sending."
url: https://kafka.apache.org/44/configuration/producer-configs/#linger.ms
version: "4.4"
fetched: 2026-11-27
quote: 'This linger.ms setting defaults to 5, which means the producer will wait for 5ms or until the record batch is of batch.size (whichever happens first) before sending the record batch.'
answers: [P16]
---
