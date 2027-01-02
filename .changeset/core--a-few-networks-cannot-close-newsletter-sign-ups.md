---
"@brains/utils": patch
"@brains/forms": patch
"@brains/newsletter": patch
"@rizom/brain": patch
---

A few networks can no longer use up the newsletter's sign-ups for everyone else. The form still takes 100 attempts an hour and 10 from one network, but only 20 of the 100 now go to networks that made one already. The other 80 are kept for first attempts, so it takes 80 networks instead of 10 to close the form and the brain's confirmation mails. Visitors behind a proxy the brain was not told about share the 20, where they shared 100 before: set `http.proxy` to match your proxy.
