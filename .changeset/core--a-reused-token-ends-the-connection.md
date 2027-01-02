---
"@brains/auth-service": patch
"@rizom/brain": patch
---

A copied refresh token no longer keeps a stranger connected. When a refresh token or an authorization code is used a second time, two parties hold it. The brain refused the second use but left the connection open to whoever came first. Now the whole connection ends, with every token issued under it, and the app has to be connected again. An app whose answer was lost on the way may ask again within a minute and gets the same new token, so a broken line or a restart of the brain does not disconnect it. The same now holds for an app that refreshes several times at once: each request gets an answer, where all but one used to be refused.
