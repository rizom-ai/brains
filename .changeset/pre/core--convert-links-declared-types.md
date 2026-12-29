---
"@rizom/brain": patch
---

The link conversion (`system_convert-links`) now converts links in posts, decks, FAQs, newsletters, seminars and every other type whose fields sit in its header. It checked each rewrite against the body alone, which these types cannot read without their header, so it left every link in them as written. A FAQ's list of sources still stays as written.
