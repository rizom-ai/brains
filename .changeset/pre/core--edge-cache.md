---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/http-host": patch
"@brains/site-builder-plugin": patch
"@brains/cloudflare-cache": patch
---

Let the brain own its edge caching. With `http.edgeCacheSeconds`, production site pages tell a CDN how long to keep them (`CDN-Cache-Control`) while browsers keep them a minute; a route's own response never carries it, so form and sign-in pages stay uncached without a path list. After each production build the site builder asks for the edge to be emptied, and the new `cloudflare-cache` plugin does that with a zone-scoped purge token.
