---
"@brains/web-chat": patch
"@rizom/brain": patch
---

Fix Studio Chat draft sync and canvas recovery behind HTTPS proxies. Check requests against the public origin instead of the internal HTTP address.
