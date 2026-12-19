---
"@brains/agent-discovery": patch
---

`agent_connect` waits at most 5 seconds for the new peer's trusted skills and reports the connect on its own. A slow peer finishes in the background or is asked again by the daily refresh, and a failed refresh is logged instead of failing a connect that already succeeded.
