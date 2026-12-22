---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/plugins": patch
"@brains/chat": patch
---

A chat attachment that arrives as a link, and a message interface's linked inbound attachment, are now downloaded only from a public `https` address. A link to a loopback or private address, or one that redirects to one, is skipped with "Could not read file upload" instead of being fetched, and a download stops at the upload limit even when the platform declares no size. Each download gives up after a minute.
