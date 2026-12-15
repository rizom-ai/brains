---
"@rizom/brain": patch
---

The agent reads Administration with `admin_people`, `admin_invitations`, `admin_peers` and `admin_audit`, and changes access with `admin_act`: roles, suspension, deletion, passkeys, sessions, channel identities, peer links and invitations, each asking first as Studio does. Actions that hand back a setup link stay in Studio.
