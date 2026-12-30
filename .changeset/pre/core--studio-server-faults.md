---
"@rizom/brain": patch
---

Fixes for text that could be lost, and for who could read what in Studio's History.

- **Your text stays.** A create or generate in chat, or from a connected AI tool, no longer deletes an entry with the same title because its publication failed. Only an empty placeholder the brain made itself is replaced. When a job cannot be started, an entry that already holds text stays and is marked failed.
- **New text is saved as you gave it.** The brain no longer saves the text of an earlier question in its place. A short text sent as a whole message can still be read as the answer to that question: check the preview before you approve.
- **History shows people only what they may read.** Trusted people no longer see titles of restricted entries, also when an entry was renamed or restricted later. The message of a background job is for Admins. Lines from before this update are shown to Admins only.
- **A message to a colleague is not sent twice.** When it is not certain that a message arrived, Studio keeps saying so and asks you to check the conversation.
- **Translations.** Opening a new translation can no longer overwrite one that a colleague saved in the meantime.
- **Images.** Changing only an image's title no longer marks its alt text as written by you.
- **Home** opens when more than 50 things need you. It lists the most severe and counts all of them.
