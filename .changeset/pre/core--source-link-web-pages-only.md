---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/ai-service": patch
---

A source in an answer is linked only to a web page. Before, a tool's own sources, a peer's sources and retrieved context could carry a `javascript:`, `data:` or relative address as the source's link, and Studio and the member web chat put it in the link as it stood. Now a source citation keeps its `url` only when it is an absolute `http` or `https` URL; any other address is dropped and the source is listed without a link. This applies to new answers and to sources in chat history when they are shown again.
