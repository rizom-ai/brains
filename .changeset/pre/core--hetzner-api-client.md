---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Deploy scripts and operator commands now reach the Hetzner API through one client, `deploy/scripts/hetzner-api.ts`, which `brain init` and `brains-ops init` add to generated projects. Every Hetzner request now has a timeout and refuses redirects, including server provisioning and SSH key registration, which had neither. Failure messages name the step and status but never echo the response body.
