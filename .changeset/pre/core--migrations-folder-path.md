---
"@rizom/brain": patch
---

A brain finds its database migrations in a folder whose path has a space, and on Windows. The folder was taken from a file URL's pathname, which keeps `%20` and, on Windows, a slash before the drive.
