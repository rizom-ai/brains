---
"@brains/auth-service": patch
"@brains/matrix-server": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

A brain with its own Matrix homeserver now sets up each person's Matrix encryption before their Matrix app does. It signs in to the person's account as a device named "your brain", sets up cross-signing, secret storage and key backup, and keeps the recovery key. A person's first Matrix sign-in then asks them to confirm their identity instead of to create and keep a recovery key. On each start the brain replaces its previous device, so a person's device list holds one "your brain". An account whose keys another app already set up is left alone.
