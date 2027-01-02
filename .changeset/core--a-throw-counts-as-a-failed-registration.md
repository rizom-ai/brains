---
"@brains/auth-service": patch
"@rizom/brain": patch
---

A passkey that cannot be registered now says so, whatever is wrong with it. Opening a setup link and answering with a passkey made for another website, or one the brain could not read, used to end in "Internal Server Error" without a trace in Access activity. It now gets the same answer as any other registration that fails, Access activity shows it, the brain's log says what was wrong, and the setup link still works for another try.
