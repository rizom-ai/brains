---
"@brains/chat": patch
"@brains/matrix-server": patch
"@brains/ai-service": patch
"@brains/ai-evaluation": patch
"@brains/contracts": patch
"@brains/core": patch
---

Corrections to how the brain behaves where others read along:

- An approval that expired because someone joined the conversation is answered with one message that names nothing. An approval someone may not give stays open for the person who may.
- Someone invited to a private Matrix room later can no longer be handed what was said there before: the brain sets the history of its rooms, and of private rooms where it has the rights, to begin at the invitation.
- Asked whether anything is hidden from a conversation, how much, or which, the brain always gives the same answer. Asked about something said before others could read along, it says that it does not use that here.
- When it cannot find what a person asks to read, change or delete in a shared place, it offers to do it in private, whether or not the entry exists.

On Matrix:

- The brain joins a room when a teammate with trusted access invites it, not only direct chats.
- In a room with more than two people it answers only when mentioned or replied to, also when that room began as a direct chat.
- The typing notice stops as soon as the answer is there.

In every chat, the brain can save an earlier answer as a note, not only the latest, and can change who may see an entry.
