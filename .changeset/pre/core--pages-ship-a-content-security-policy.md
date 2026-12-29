---
"@rizom/brain": patch
"@brains/console-theme": patch
"@brains/dashboard": patch
"@brains/http-host": patch
"@brains/paperstage-intake": patch
"@brains/studio": patch
"@brains/utils": patch
"@brains/web-chat": patch
---

Studio, Chat in Studio, the public dashboard and the brain's own Ask page now send a full Content-Security-Policy: a script that is not the brain's own does not run, and the page cannot be framed, given another base address or made to post a form elsewhere. Studio still shows the site preview, documents and linked images, and still hands an app password to `brain vault` on your computer. The dashboard and the Ask page still count in Cloudflare Web Analytics. Pages of your site are left as they were, including an Ask page your site brings itself, because they may hold embeds and scripts you chose.
