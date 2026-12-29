---
"@brains/paperstage-intake": patch
"@brains/forms": patch
"@brains/utils": patch
"@brains/site-builder-plugin": patch
---

Keep a visitor's console clean on Paperstage pages. Asking on stage tells a visitor who isn't signed in "no" without an error, a new talk's page only keeps it with an email when the browser is signed in, form and Paperstage pages let the site's Cloudflare analytics load so they're counted too, and every site build writes `/favicon.ico` from the site's icon.
