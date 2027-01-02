---
"@brains/auth-service": patch
"@rizom/brain": patch
---

A passkey answer that is wrong in any way now counts as a failed sign-in. An answer given to another website, or one the brain could not read, used to end in "Internal Server Error" without a trace in the access log. It now gets the same answer as a wrong passkey, is counted within the same limits, and the brain's log says what was wrong with it.
