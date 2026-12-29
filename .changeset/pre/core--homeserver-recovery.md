---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/deploy-support": patch
"@brains/matrix-server": patch
---

The files people send in Matrix rooms are now part of the homeserver's backup before each deploy. A new deploy script, `restore-homeserver.ts`, puts the last backup back, and the brain's health says when its homeserver does not answer.
