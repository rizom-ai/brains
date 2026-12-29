---
"@brains/site-builder-plugin": patch
"@brains/directory-sync": patch
"@rizom/brain": patch
---

A deploy rebuilds the production site even when the brain's startup import had a failure. Before, one file the import could not read meant the startup content never settled, so production kept the pages the previous version built while preview, which builds on content changes, moved on. The site is now built again from stored content, and the failure is logged. The directory-sync status reports the last startup import (when it ran, whether it succeeded, what it imported and failed) and the open issues with their paths, kept apart from the recent runs that periodic syncs push it out of.
