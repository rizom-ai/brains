---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/deploy-support": patch
---

Provisioning now gives each brain's server a Hetzner firewall: SSH stays open, and ports 80 and 443 answer only Cloudflare's address ranges, refreshed on every deploy. A request can no longer skip the edge and name its own visitor address. The rover-pilot deploy workflow checks origin TLS through Cloudflare instead of at the server's address.
