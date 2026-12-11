---
"@rizom/brain": patch
---

A brain's site can be installable: with `plugins.site-builder.installable` set (optionally `shortName`, `themeColor` and `backgroundColor`), every build writes `/site.webmanifest` from the site's title, description and icon, and `/site-sw.js`, a service worker that keeps the pages and files a reader opens so they read again without a connection. Every page links the manifest and registers the worker. The worker asks the network first, keeps only what the brain marks as cacheable (never `no-store` or `private`, so signed-in surfaces are not kept), serves versioned files and other sites' fonts from its copy, and shows an offline notice for a page never opened.
