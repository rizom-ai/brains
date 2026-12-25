---
"@brains/matrix-server": patch
"@brains/chat": patch
"@brains/utils": patch
"@rizom/brain": patch
---

A brain that starts during a deploy no longer signs the older one's Matrix bot out while that one still runs, so an answer it is writing arrives. The older start's devices are removed once it has stopped. An "I didn't get to this one" notice that fails during a deploy is sent by the newer brain instead of being given up.
