---
"@rizom/brain": patch
"@brains/comments": patch
"@brains/matrix-server": patch
"@brains/studio": patch
---

A brain now stops at once while someone has an entry or a room open in Studio. The open page waits for news of comments or messages, 25 seconds at a time, and the brain waited for that answer before it stopped. A restart or deploy could take 25 seconds longer because of it, and a server that gives a container less time than that ended the brain by force. Open pages are now answered when the brain begins to stop, and ask again once it is back.
