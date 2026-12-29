---
"@brains/a2a": patch
"@brains/action-items": patch
"@brains/agent-discovery": patch
"@brains/ai-service": patch
"@brains/conversation-memory": patch
"@brains/document-plugin": patch
"@brains/entity-service": patch
"@brains/faq": patch
"@brains/image-plugin": patch
"@brains/link": patch
"@brains/mcp-service": patch
"@brains/playbooks": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@rizom/brain": patch
---

Work the brain does in the background no longer passes over what you did meanwhile, or stays unfinished without saying so:

- A chat message you ask the brain to forget is forgotten in an ordinary reading of the conversation too.
- A contact set back to discovered in its file can no longer be contacted. Before, its approval stayed. A contact whose entry already says discovered loses a leftover approval when the brain starts; approve it again to contact it.
- A copy of a peer's entry that you drop while it is being refreshed stays dropped.
- A peer's new card is applied by the next check when saving it failed.
- A link you publish or delete while it is being captured stays as you left it. A link that could not be captured now says `failed` instead of `pending`; ask for it again to try again.
- An entry, image or document whose generation never started is marked failed instead of generating forever, and a good image or document draft stays a draft when a later step fails.
- You can approve an action for the whole fifteen minutes its request is shown.
- A guide that comes back to an earlier step checks that step again.
- A question from another brain is answered once when it is delivered twice, and one that ran out of time stays failed.
- Declining a captured question from an old Inbox view no longer deletes it when it was published since.
