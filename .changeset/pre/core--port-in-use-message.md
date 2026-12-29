---
"@brains/http-host": patch
"@rizom/brain": patch
---

`brain start` on a port another process holds now prints one line naming the port and how to pick another (`port` in `brain.yaml`), and exits with status 1. Before, the same message was buried in several kilobytes of minified bundle source and Bun's own error.
