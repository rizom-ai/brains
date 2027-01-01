---
"@rizom/brain": patch
"@brains/action-board": patch
---

When the brain looks for tasks in a project that doesn't exist, it is now told so and sees which projects there are. It used to get an empty list, as if there were no tasks, and could miss the one it was asked about.
