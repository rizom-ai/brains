---
"@rizom/brain": patch
"@brains/auth-service": patch
---

Signing in through another brain now matches the exact brain a person linked. Before, a brain on a hostname's default port could sign in as someone who had linked a brain on another port of the same hostname. Existing links keep working; nobody needs to link again.
