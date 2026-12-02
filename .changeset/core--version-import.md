---
"@rizom/brain": patch
---

A brain that starts from its files reads every language version, also those next to an entry stored as markdown, such as `site-info/site-info.zh-TW.yaml`. A full scan of the content folder passed over these, so a brain rebuilt from its content had no translated site.
