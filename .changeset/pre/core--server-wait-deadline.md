---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

`deploy/scripts/provision-server.ts` now waits at most five minutes of real time for a new server to come up, instead of a fixed count of polls that slow responses could stretch. The wait is shared with operator provisioning through `waitForHetzner` in `deploy/scripts/hetzner-api.ts`.
