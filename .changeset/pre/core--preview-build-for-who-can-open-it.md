---
"@rizom/brain": patch
"@brains/site-builder-plugin": patch
---

The preview build is now offered only to those who can open the preview. While the preview requires login, only admins see **Build preview** in Studio's Site page and command palette, and the agent's `site-builder_act` tool runs `build-preview` only for admins, telling anyone else it needs admin permission. A public preview stays every Trusted member's to build.
