---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A brain's Matrix bot shows under the brain's own name instead of "_brain 💕", and follows when the brain is renamed. The homeserver no longer adds 💕 to the names of new accounts, and the brain removes it from names the homeserver assigned earlier, for people whose Matrix keys it holds. Names people chose themselves stay as they are.
