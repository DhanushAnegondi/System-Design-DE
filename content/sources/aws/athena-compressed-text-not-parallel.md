---
id: aws--athena-compressed-text-not-parallel
tool: aws
claim: "AWS says compressed text files such as JSON cannot in general be processed in parallel, while big uncompressed files are often split."
url: https://docs.aws.amazon.com/athena/latest/ug/performance-tuning-data-optimization-techniques.html
version: "latest"
fetched: 2026-11-28
quote: "Most compression formats require the reader to read files from the beginning. This means that compressed text files cannot, in general, be processed in parallel. Big uncompressed files are often split between workers to achieve higher parallelism during query processing"
answers: []
---
