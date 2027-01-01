---
"@brains/auth-service": patch
"@brains/paperstage-intake": patch
"@brains/http-host": patch
"@brains/utils": patch
"@rizom/brain": patch
---

One visitor can no longer stop everyone else from connecting an app such as Claude, signing in with another brain or using Paperstage when a brain is behind a proxy that `http.proxy` does not name. Every visitor has the proxy's address there, and these three still counted them all as one network. They now keep only the limits for everyone together, as forms and visitor questions already did: 300 new apps a minute, 1,000 started sign-ins in ten minutes, and in Paperstage 30 drawings and 30 outlines an hour within the brain's budget for visitors. Where the proxy names its visitors, as the generated deployment does, the limits for one network stay, and a home connection's IPv6 addresses now count as one network when it connects apps.
