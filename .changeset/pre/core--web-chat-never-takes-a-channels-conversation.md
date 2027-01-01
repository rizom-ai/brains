---
"@brains/web-chat": patch
"@brains/conversation-service": patch
---

A person with Trusted access can no longer get a channel's or room's conversation into their own Chat. Before, someone who sent Chat the id that conversation would get, before anyone had spoken there, became its owner. They could then read everything said to the brain in that channel, answers for admins included. Chat and the remote agent now start a conversation only under an id of their own, and a conversation stays with the place it began in. A program that calls `/api/agent/chat` with ids it makes itself must use a UUID for a new conversation.
