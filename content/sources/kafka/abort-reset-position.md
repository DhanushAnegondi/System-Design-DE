---
id: kafka--abort-reset-position
tool: kafka
claim: "After an abort the application must reset the consumer position to reprocess the records."
url: https://kafka.apache.org/44/design/design/
version: "4.4"
fetched: 2026-11-27
quote: "the current position of the consumer must be reset explicitly so that it can reprocess the records processed by the aborted transaction."
answers: [P10]
---
