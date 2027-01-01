---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

A new fleet repository starts on the current Brain version. `brains-ops init` wrote a version from April 2026 into `pilot.yaml`, which could not read the configuration the same tool generates, so the first brain never started. It now writes the version released together with `@rizom/ops`. A repository created earlier keeps its `brainVersion`: if that is `0.1.1-alpha.14`, change it yourself.

A new fleet repository no longer names someone else's domain. Its example user is `alice.example.com`, and `brains-ops render` does not look up or contact example names.

A deploy installs the nightly backup also when the TLS check of a public address fails. On a subdomain such as `mybrain.example.com` that check always fails for the preview address, so a brain there never got its backups. Existing repositories get this with `brain init . --deploy`. The deployment guide now says what works on a subdomain.
