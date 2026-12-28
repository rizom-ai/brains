---
"@rizom/brain": patch
"@brains/matrix-server": patch
---

Matrix apps no longer show a password field for a brain's homeserver. It never worked: people sign in through their brain and have no Matrix password. The brain also stops answering `/_tuwunel/local_user_count`, which told anyone how many accounts the homeserver has, and the homeserver's other operator pages. The sign-in pages people's apps use still work.
