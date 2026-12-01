---
"@rizom/brain": patch
---

A brain whose database still holds entries of a type no loaded plugin registers answers questions again. Since alpha.841 such an entry made the startup check of the search index fail on every try, so Chat, the site's ask box and the MCP chat tool kept replying "I'm still getting the knowledge base ready". Those entries are now left out of the index.
