---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Deploy scripts and operator commands now reach the Cloudflare API through one client, `deploy/scripts/cloudflare-api.ts`, which `brain init` and `brains-ops init` add to generated projects. DNS updates during deploys now have a timeout and refuse redirects, as does setting a zone's SSL mode to strict. A failed Cloudflare request reports the step, the status and Cloudflare's own error messages, and no longer echoes the raw response.
