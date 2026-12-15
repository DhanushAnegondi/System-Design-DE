---
id: postgres--logical-decoded-commit-order
tool: postgres
claim: "Logical decoding emits transactions in commit order, each change between its transaction's begin and commit; rolled-back transactions are never decoded."
url: https://www.postgresql.org/docs/19/logicaldecoding-output-plugin-writing.html
version: "19"
fetched: 2026-12-15
quote: "Concurrent transactions are decoded in commit order, and only changes belonging to a specific transaction are decoded between the begin and commit callbacks. Transactions that were rolled back explicitly or implicitly never get decoded."
answers: []
---
