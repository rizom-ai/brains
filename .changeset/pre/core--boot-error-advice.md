---
"@rizom/brain": patch
---

`brain start` no longer advises deleting the data directory after a database error. It keeps the error, says the data directory was left untouched, and gives safe next steps: check that it is writable and has free space, copy it before trying anything else, and report the error if it persists. When a missing model key or model stops the brain before its migrations, the closing line says no migration ran, not that migrations failed. A malformed `brain.yaml` is reported as a normal failure that names the file and the place of the error.
