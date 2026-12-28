---
"@rizom/brain": patch
---

Back up a brain that still has the auth files its database replaced. `brain backup` refused them as unsupported storage. The brain has not read them since the move to `auth.db`, so the backup leaves them out. A refusal now names every file under `data/` that it does not know, not only the first.
