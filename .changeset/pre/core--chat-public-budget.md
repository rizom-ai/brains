---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/public-spend": patch
"@brains/web-chat": patch
"@rizom/brain": patch
---

Public requests on Discord, Slack and Matrix now share the site's public Ask budget. Each turn reserves $0.05 and counts the full amount when the cost is unknown. Without credit the brain declines instead of calling the agent. Owners and people with a trusted or admin role are unaffected.
