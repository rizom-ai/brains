---
"@rizom/brain": patch
---

When directory-sync cannot start, the brain counts its startup import as failed and writes no ready-state defaults, such as a site's starting texts, over content that may still be on disk. Before, a directory-sync that failed to start never said an import was pending, and every default was written.
