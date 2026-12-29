---
"@rizom/ops": patch
---

`@rizom/ops` no longer reads a brain's encryption key under its earlier name, `accountSettingsEncryptionKey`. Every brain's key moved to `brainEncryptionKey`, and the deploy script now passes `BRAIN_ENCRYPTION_KEY` from that field alone. A secrets file that still uses the old name is refused. Fleets with the deploy script that fell back to the old name are upgraded to the current one.
