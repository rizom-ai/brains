---
"@rizom/brain": patch
---

The web and worker roles collect their garbage in full every 30 seconds. An import burst's garbage no longer stays resident: in the import-burst soak, memory growth drops from ~300 MB to ~200 MB, for a ~30 ms pause every 30 seconds.
