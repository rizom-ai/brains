---
"@rizom/brain": patch
---

An entry that could not be published says why. Studio's **Failed** column showed "It could not be published." for everything, also when the brain itself had refused the entry for a reason you can correct. It now says so: "Bluesky posts are at most 300 characters; this one has 420", "LinkedIn is not configured: add social-media.platforms.linkedin to brain.yaml", "LinkedIn connection expired: reconnect in Studio". **Publish now** says the same where it said "The operation failed". What a destination answered stays in the log, because it can name hosts and credentials.

Package authors: give `PublishNotSentError` a `publicMessage` for a refusal the person who published can correct. Without one they read that it could not be published.
