---
"@rizom/brain": patch
"@brains/ai-service": patch
"@brains/chat": patch
"@brains/comments": patch
"@brains/contracts": patch
"@brains/conversation-memory": patch
"@brains/conversation-service": patch
"@brains/studio": patch
"@brains/utils": patch
"@brains/webdav": patch
---

The brain can suggest comments from conversations. With `captureComments` on for conversation memory (off unless turned on), what people say about a passage of an entry, in the room about that entry or in a channel where they linked to it, is suggested as a comment on it, in their own words and under their own names. Suggestions show beside the entry in Studio, where **Add to comments** makes one a thread and **Dismiss** removes it; until then only the people of that conversation see it. A room about an entry is read for this alone: nothing else is recorded from it. A passage found from words read off the page now takes in the Markdown mark it opens or closes.
