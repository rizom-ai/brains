---
"@rizom/ops": patch
"@brains/deploy-support": patch
"@rizom/brain": patch
---

Every fleet brain gets its own encryption key, for its account settings and the Matrix keys it holds. The new `brains-ops secrets:ensure-keys` command, run by the Reconcile workflow with the pilot's age identity, generates the key for any brain that lacks one and stores it in that brain's encrypted secrets file. Deploys pass it to the brain as `ACCOUNT_SETTINGS_ENCRYPTION_KEY`, and the Kamal secret list includes it. `secrets:encrypt` keeps an existing key. It now refuses to rewrite an encrypted secrets file it cannot read, where it used to drop that file's stored secrets without a word.
