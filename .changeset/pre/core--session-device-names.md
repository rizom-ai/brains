---
"@brains/auth-service": patch
"@brains/contracts": patch
"@brains/studio": patch
"@rizom/brain": patch
---

Signed-in sessions are named by the browser and system they signed in from, such as "Firefox on macOS" or "Chrome on Android". The brain keeps only that short name, never the full browser identification string. Studio's account page shows the name on each session, and the current session shows it next to its sign-in date. Sessions from before this change, or from a browser the brain doesn't recognize, keep today's wording.
