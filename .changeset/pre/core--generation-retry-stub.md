---
"@brains/blog": patch
"@brains/decks": patch
"@brains/newsletter": patch
"@brains/note": patch
"@brains/plugins": patch
"@brains/refined-note": patch
"@brains/social-media": patch
"@rizom/brain": patch
---

Retrying a generation no longer treats its own failed placeholder as a competing record and asks AI to replace the requested title. Another record with the proposed title still triggers the usual collision check.
