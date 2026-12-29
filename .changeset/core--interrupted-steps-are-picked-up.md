---
"@brains/auth-service": patch
"@brains/chat": patch
"@brains/contracts": patch
"@brains/conversation-memory": patch
"@brains/deploy-support": patch
"@brains/studio": patch
"@rizom/ops": patch
"@rizom/brain": patch
---

A brain that is killed halfway through a step picks it up without undoing or repeating it.

- **Channel notices:** a notice that may have reached the channel is looked for there before it is posted again. When the brain cannot tell, for example because it may not read the channel's history, it does not post it twice: the notice waits in the Inbox, where you can post it.
- **The first setup link:** a link that was mailed just before the brain was killed keeps working, next to the one the next start mails. Using one ends the other.
- **Moving to a backup volume:** once the brain has started on the new volume, a move that was killed is finished by the next run. Before, the next run went back to the old directories, without what the brain had written since.
- **Images and documents in Studio:** details that were saved but could not be read back are shown as saved.
