---
"@brains/agent-discovery": patch
---

If a hosted model stalls while updating the skills a brain advertises, cancel that request after 90 seconds and let the worker retry. Local models keep the full worker deadline.
