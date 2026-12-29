---
"@brains/forms": patch
"@brains/paperstage-intake": patch
"@rizom/brain": patch
---

A built-in form can now issue its token when a visitor saves instead of when the page loads (`tokenAt: "save"`). Loading such a page counts against no admission limit. Its script asks the form's `/token` path for a token just before posting, and a post that arrives without one is issued a token then. Forms that don't set it work as before.

Paperstage's editor at `/write` uses it. Opening the editor no longer counts toward the forms engine's hourly caps of 1,000 requests and 1,000 tokens, so a crowd that opens the editor can't lock it for everyone. Only making a paperstage counts, and Make still keeps its token as this browser's proof for later edits.
