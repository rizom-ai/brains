---
"@rizom/brain": patch
---

An installable site with an SVG icon gets PNG icons drawn from it at build time: `/apple-touch-icon.png` (180×180, opaque) linked on every page, so an iPhone's home screen shows the site's own icon, and `/icon-192.png` and `/icon-512.png` in the manifest. A site's own file under any of these paths is kept. `@rizom/brain` adds `@resvg/resvg-wasm` as a runtime dependency.
