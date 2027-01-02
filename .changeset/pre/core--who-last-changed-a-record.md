---
"@rizom/brain": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/studio": patch
---

A brain now keeps who last changed each record. A record's page in Studio says "Last changed by" with the member's name under "Added by", and a document's page lists it among its facts. The name is the last person who changed the record, in Studio, in a conversation, over MCP, or through the drive that Obsidian and Neovim use. The brain's own upkeep, such as tagging and summaries, does not count as a change, so the name stays that of the last person. Only the brain's own members are told: visitors and other brains are not. A record nobody has changed since it was made says nothing, and a change that arrives through the content repository leaves the name as it was.
