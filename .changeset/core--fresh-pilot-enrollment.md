---
"@brains/deploy-support": patch
"@rizom/ops": patch
"@rizom/brain": patch
---

Let private pilot operators opt into automatic first-use SSH enrollment for a newly created server. Require a creation-time firewall, a five-minute proof and a checked pin-only PR. Existing servers, replacements and ordinary deploys cannot enroll. The pilot provisioning workflow now requires explicit policy configuration; upgrade verifiers before using the new binding method.
