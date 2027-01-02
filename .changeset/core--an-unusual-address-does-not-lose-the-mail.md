---
"@rizom/brain": patch
---

Mail with an unusual address reaches the Inbox. Incoming mail was dropped for good, without a word to anyone, when its sender, a recipient or its Reply-To was at a domain with letters of its own (`müller.example`), had such letters or two dots in the name, or had a domain without a dot, such as `root@localhost`. Every address is now kept as the mail wrote it. A Reply-To that mail cannot be sent to is left out, so an answer goes to the sender, and mail that names no sender is classified like any other. Mail that was dropped before stays in the mailbox and is not read again.
