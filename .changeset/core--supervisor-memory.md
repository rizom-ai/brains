---
"@rizom/brain": patch
"@brains/directory-sync": patch
"@brains/app": patch
"@brains/core": patch
"@brains/ai-service": patch
---

A running brain uses about 270 MB less memory. The supervisor no longer loads the brain: it runs the migrations in a child that exits, then starts web and worker. Loading `brain.js` no longer evaluates every command and the whole canonical brain, so `brain --version` and every command but `start`'s app roles load a fraction of it.
