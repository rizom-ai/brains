---
"@brains/agent-discovery": patch
"@brains/ai-service": patch
---

Distinguish a question for the whole network from a request to message one contact. When individual messaging is unavailable, tell the requester instead of looking up the contact or suggesting a broadcast. The requester still reviews every outgoing message and its recipients.
