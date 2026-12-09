---
"@brains/contracts": patch
"@brains/discussions": patch
"@brains/hacker-news": patch
"@rizom/brain": patch
---

A brain can now tell when people discuss its work on Hacker News. Add `discussions` and `hacker-news` to a brain: every 15 minutes it looks for Hacker News stories and comments that link to the brain's domain (and any listed under `plugins.hacker-news.domains`), and lists each thread in the Inbox under **Discussions** with its points, comment count and what is new. Opening a thread shows its newest comments; **Done** quiets it until more comments arrive, and **Dismiss** quiets it for good. Comments are read from Hacker News when a thread is opened and never stored.
