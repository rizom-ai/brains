---
"@rizom/site-rizom-ai": patch
---

rizom.ai is the Rizom Foundation's own site, the platform it holds among its pages, and its chrome says so. Every page carries the same bar: Docs, Ask, Writing, Events and Foundation. GitHub moves to the footer, beside the docs that already link the code. rizom.ai has no strip naming rizom.work above its bar, and its footer leaves out rizom.work's column, so the Foundation's site sends no one to the company. rizom.work keeps its strip and all three footer columns. `createSiteLayout` takes `strip: false` to leave the strip out, and the footer grid fits two columns as well as three.
