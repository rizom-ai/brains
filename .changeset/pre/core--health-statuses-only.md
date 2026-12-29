---
"@rizom/brain": patch
---

The unauthenticated `/health/ready` and `/health/operate` endpoints no longer show raw error text. Each check now carries only its name and its status (`healthy`, `degraded` or `unhealthy`), and an open projection circuit carries no reason. Before, a degraded brain showed anyone the check's message and details: database errors with file paths, SQL, stack fragments, upstream responses and entity ids. Status codes, `status`, `operationalStatus`, the numeric queue and worker signals and the `app` block are unchanged, so probes, the pre-deploy readiness check and `brains-ops verify-user` read the same fields. The full messages, details and circuit reasons go to the brain's log when an endpoint's problems change, and stay available in-process to Studio and plugins through `context.readiness()`.
