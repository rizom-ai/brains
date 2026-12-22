---
"@rizom/brain": patch
"@brains/a2a": patch
---

Asking another brain no longer follows a redirect from that brain's endpoint. A brain whose checked public address answered the question with a redirect could send your Brain's signed request on to a private address or another host; the redirect is now refused as a failed answer, and the question is not sent again.
