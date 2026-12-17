---
"@brains/a2a": patch
"@brains/http-signatures": patch
"@rizom/brain": patch
---

The A2A endpoint is stricter about what it fetches, holds and reports. A signed request's key set is fetched from public addresses only, with redirects checked again, a time limit and a size limit. A request body over 2 MiB is answered with 413, a public caller over its allowance leaves nothing behind, and the number of tasks held at once is bounded. A turn that ends in an error is now reported as a failed task rather than a completed one, and a public caller is told only that the brain could not answer, not why.
