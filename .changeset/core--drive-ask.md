---
"@brains/contracts": minor
"@brains/web-chat": minor
"@brains/webdav": minor
"@rizom/brain": minor
---

A sync client's person can ask the brain from their notes app.

- `agent:ask` and `agent:ask-confirm` in `@brains/contracts`: one turn with the agent, and a yes or no to a change it waits to make, for a person who reached the brain a way that holds no agent. Web Chat answers both: it runs the turn as that person, in a conversation of theirs that it made (an id the asker names is continued only when it exists and is theirs), with the entry they have open framed as reference material it cannot break out of. Chat stays for admins and trusted people.
- `POST /dav/.brain/ask` with `{ question, conversation?, path? }` and `POST /dav/.brain/ask/confirm` with `{ conversation, approval, confirmed }`, for sync clients with an app password that may save. The drive says who is asking and reads the open file at their scope. The answer is the text, each source as its file on the drive where the asker may see one, and each waiting change by its summary; a change's arguments and a failed turn's error text stay in the brain. Bodies and ids are bounded.
- Conversations asked this way are recorded under the interface type `obsidian`.
- The Rizom Brain plugin for Obsidian has an "Ask your brain" panel that uses both, and saves a captured web address as a link through it.
