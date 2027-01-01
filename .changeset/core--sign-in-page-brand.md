---
"@rizom/brain": patch
"@brains/auth-service": patch
---

The sign-in page and the pages around it (setting up a passkey, approving an app or another brain, an inactive setup link, the admins-only preview notice) now look like Studio: the same colors and typefaces, light or dark as you chose in Studio or as your system is set, and readable on a phone. The page shows the address you are signing in to. While your passkey is being asked for, the button waits and says so, and a cancelled or timed-out attempt is explained in plain words instead of a browser error. These pages no longer load fonts from Google; they request nothing from any other site.
