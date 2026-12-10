---
"@rizom/brain": patch
---

Connecting a mailbox no longer triages its whole history. The first run starts from now: mail already in the mailbox is left alone, and only mail that arrives afterwards reaches the Inbox. To include recent mail, set `backfillDays` in the email interface's `imap` settings; the first run then reads the mail received within that many days, and nothing older. The same applies when the mail server rebuilds the mailbox.
