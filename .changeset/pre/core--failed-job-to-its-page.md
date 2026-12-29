---
"@brains/studio": patch
"@rizom/brain": patch
---

A failed job on Home links to its plugin's page, "See what failed", where it can be read and run again. A failed site build opens the Site page with its diagnostics and the build actions. It used to lead to History, which only repeated the failure. A job whose plugin has no page still links to History. History's job lines now keep the job type they came from.
