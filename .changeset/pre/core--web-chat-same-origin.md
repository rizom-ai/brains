---
"@rizom/brain": patch
"@brains/web-chat": patch
---

A page on another site can no longer start a chat turn, upload a file or change a conversation as the person signed in to the brain. The chat endpoints now refuse a signed-in browser request that does not come from the brain's own address.
