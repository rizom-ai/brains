---
"@brains/paperstage-intake": patch
---

Paperstage's editor stays responsive with a long outline: its colored mirrors are painted once a frame instead of inside every input event, which laid the whole outline out twice per change (a 50,000-character paste froze the tab for seconds), and a long outline plays after a longer pause in typing. Near the 60,000-character limit a count shows beside the outline; past it the count says by how much, and Make says so in the editor instead of posting and being refused.
