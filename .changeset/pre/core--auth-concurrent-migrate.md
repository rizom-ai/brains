---
"@brains/auth-service": patch
"@rizom/brain": patch
---

The web and worker processes can open the auth database at the same moment, on a new brain or after an upgrade with a new auth migration. The one that lost used to fail with "table already exists", and its process came up without auth. It now sees the migrations the other process applied and starts.
