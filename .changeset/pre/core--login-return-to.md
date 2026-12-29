---
"@brains/auth-service": patch
"@rizom/brain": patch
---

The sign-in and passkey setup pages now encode the values they embed, and the path a brain returns you to after signing in or out is always a path on that brain; anything else falls back to the home page. Auth pages are also served with `X-Content-Type-Options: nosniff`.
