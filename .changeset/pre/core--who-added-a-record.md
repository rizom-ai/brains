---
"@rizom/brain": patch
"@brains/entity-service": patch
"@brains/core": patch
"@brains/plugins": patch
"@brains/studio": patch
"@brains/conversation-memory": patch
---

A brain now keeps who added each record. Until now a decision recorded by hand said only "Recorded by hand", and no note, document or other record said who made it. A record's page in Studio now says "Added by" with the member's name, a document's page lists it among its facts, and the Memory page says "Recorded by Niels" where it said "Recorded by hand". The name comes from whoever was signed in when the record was made, in Studio, in a conversation, over MCP, or through the drive that Obsidian and Neovim use; it is not taken from what the record says of itself, and later changes leave it alone. Only the brain's own members are told: visitors and other brains are not. Records made before this, and files that arrive through the content repository, name nobody.
