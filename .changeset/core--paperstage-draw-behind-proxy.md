---
"@rizom/brain": patch
---

Drawing a piece works on a hosted brain: behind the brain's own proxy, the editor's request is recognized as coming from the brain's own https page, and each visitor's hourly limit is their own instead of shared by everyone.
