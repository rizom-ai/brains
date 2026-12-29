---
"@rizom/ops": patch
"@brains/deploy-support": patch
"@rizom/brain": patch
---

Each fleet brain's encryption key is now named `brainEncryptionKey` in its encrypted secrets, and reaches the brain as `BRAIN_ENCRYPTION_KEY`. The key encrypts every secret the brain stores, not only account settings. `secrets:ensure-keys` moves a key stored as `accountSettingsEncryptionKey` to the new name, keeping its value. Until a brain's file is moved, deploys read the key under its earlier name.
