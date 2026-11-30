---
"@brains/directory-sync": patch
"@rizom/brain": patch
---

A deploy rebuilds the production site even when the previous container's worker runs the new process's startup import. In a rolling deploy both workers share the job queue, and the startup import's progress reached only the web process paired with the worker that ran it. The new web process then never learned that the import had finished, never settled its startup content, and never rebuilt the site. It now asks the shared queue about the import every few seconds until it settles.
