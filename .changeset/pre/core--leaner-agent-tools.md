---
"@rizom/brain": patch
---

The brain's agent no longer carries two tools it does not need: `email_triage_list`, since it already reads new mail in the Inbox and older mail as entries, and `system_convert-links`, a one-time migration. Both remain for an Admin over MCP in debug mode.
