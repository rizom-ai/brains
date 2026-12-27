---
"@rizom/brain": patch
"@brains/action-board": patch
"@brains/action-items": patch
"@brains/conversation-memory": patch
"@brains/entity-service": patch
"@brains/opportunity": patch
"@brains/opportunity-agenda": patch
"@brains/opportunity-pipeline": patch
"@brains/plugins": patch
"@brains/studio": patch
"@brains/unified-inbox": patch
---

Tasks also shows the next step of each opportunity you pursue, under To do, to whoever may read that opportunity; choosing it opens the opportunity. A project started from an opportunity no longer gets that step a second time as a task. Home counts a blocked task once: for whoever has an Inbox it is in the Inbox line, which now says what it holds. An entity type can declare `nextStep` to have its entries' next steps shown in Tasks, and a dashboard widget can name the Inbox source that holds what it counts with `attentionInInbox`.

The `globalShortcut` setting of a Studio workspace is gone, with the row of buttons on Home and Projects it filled; the menu leads to the same pages.
