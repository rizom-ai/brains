---
"@rizom/ops": patch
---

Pilot deploys no longer create a nested `www` alias for a shared-zone subdomain when its name differs from the brain's handle. The shared wildcard certificate does not cover that extra label. The zone apex and dedicated zones keep their `www` aliases.
