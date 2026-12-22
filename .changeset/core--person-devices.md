---
"@rizom/brain": patch
"@brains/matrix-server": patch
---

The brain's devices on people's Matrix accounts keep their keys on disk and run in a process of their own. They stay the same across restarts, so messages sent while the brain was down are readable afterwards. At the first start each person's device is replaced by such a one: nobody has to approve it, their identity and recovery key stay, and the old device disappears from their account.
