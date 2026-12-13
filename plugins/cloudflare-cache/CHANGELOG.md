# @brains/cloudflare-cache

## 0.2.0-alpha.1004

### Patch Changes

- [#1438](https://github.com/rizom-ai/brains/pull/1438) [`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let the brain own its edge caching. With `http.edgeCacheSeconds`, production site pages tell a CDN how long to keep them (`CDN-Cache-Control`) while browsers keep them a minute; a route's own response never carries it, so form and sign-in pages stay uncached without a path list. After each production build the site builder asks for the edge to be emptied, and the new `cloudflare-cache` plugin does that with a zone-scoped purge token.
- Updated dependencies [[`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83)]:
  - @brains/contracts@0.2.0-alpha.1004
  - @brains/sdk@0.2.0-alpha.1004
  - @brains/utils@0.2.0-alpha.1004
