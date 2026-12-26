---
"@rizom/brain": patch
"@brains/ai-service": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/playbooks": patch
---

Asking to finish a review now gets a recommendation, even when the request also asks what is still blocking. Before a reply is sent, the brain checks that it delivers the review you asked for. If the recommendation is missing, it writes the reply once more from the records it already read, without using any tools. Questions about progress, pauses and requests for a single fact are answered as before.
