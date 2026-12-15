---
id: "opensearch--deleted-documents-stay-in-segments"
tool: "opensearch"
claim: "Deleting an OpenSearch document marks it as deleted. The underlying Lucene segment can retain its bytes until rewritten or removed."
url: "https://docs.opensearch.org/latest/api-reference/index-apis/force-merge/"
version: "latest"
fetched: 2026-12-14
quote: "When a document is deleted from an OpenSearch index, it is not deleted from the Lucene segment but is rather only marked to be deleted."
answers: [G7]
---
