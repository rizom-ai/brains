---
"@rizom/brain": patch
---

`brain init` creates new `.env` files with owner-only permissions. Existing files are unchanged; run `chmod 600 .env` in an existing instance to restrict access. The headless quickstart now explains how to launch the Brain from an MCP client instead of directing users to browser setup. Setup instructions distinguish Team's Shared default in Studio from the Public default for new Markdown imports.
