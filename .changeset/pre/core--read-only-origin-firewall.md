---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Add `verify-host.ts --check-firewall` for operators who maintain Hetzner firewalls separately. Verify the authenticated server's dedicated firewall and current Cloudflare ranges without changing provider resources. Existing workflows do not switch modes automatically.
