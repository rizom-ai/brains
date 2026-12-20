---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Time out each Hetzner request in `verify-host.ts --refresh-firewall` and server provisioning after 10 seconds. A hung provider call now fails the step instead of holding the deploy until the job limit.
