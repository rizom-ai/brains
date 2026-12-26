---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/a2a": patch
"@brains/core": patch
"@brains/dashboard": patch
"@brains/http-host": patch
"@brains/plugins": patch
"@brains/utils": patch
---

A visitor who opens `/health/ready` learns only whether the brain is ready. Queue, memory and process figures, and the uptime, are kept for an admin and for requests made on the brain's own machine. `/health/operate` still names each check and daemon with its status, and the version, which a deploy is verified by. The public dashboard shows the version and uptime to a signed-in admin only. `system_status` tells a public caller only whether the brain is ready and which pages it can open, and the public Agent Card's `version` no longer names the software build. The `brains-ops` stress run reads the queue inside the container.
