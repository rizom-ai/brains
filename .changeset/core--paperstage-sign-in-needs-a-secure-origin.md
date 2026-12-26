---
"@rizom/brain": patch
"@brains/paperstage-intake": patch
---

Signing in to Paperstage at a plain http address that is not on the brain's own computer, such as `http://192.168.1.20:8080`, now shows a page that says why it cannot work there and what to set up: a `domain` in `brain.yaml`, served over https. Before, the browser quietly dropped the sign-in, or the page answered with a bare error. No link or code is mailed or accepted at such an address, and one mailed already stays good at the secure one. The editor says the same where drawing asks for an email. Signing in over https and at `http://localhost` is unchanged.
