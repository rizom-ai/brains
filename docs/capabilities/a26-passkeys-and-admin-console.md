---
id: A26
theme: Multiple people on one brain
title: Passkey login + admin console
canDo: Sign in with a passkey or through your own brain, and manage people, groups, invitations, peers and an access trail from Studio
feature: "`web` bundle — passkey sign-in and sign-in through a linked brain at `/login`, Account → Security for passkeys, sessions and linked brains, Studio → Brain → Access & visitors → Administration; app passwords for the brain's drive"
# Guide review: a guide choice does not replace sign-in or grant admin access.
packages:
  - "@brains/auth-service"
  - "@brains/admin"
  - "@brains/studio"
bundles: [web]
docs: [docs/studio]
maturity: Shipped
note: A Public invitation sets up an account, not access to an item. Keep the delivery channel, such as Matrix, connected until the recipient registers. For manual delivery, copy the single-use setup link before closing and send it privately. The recipient can register only after you confirm delivery.
checkedAt: 0.2.0-alpha.1144 # Administration gains a Groups tab. Sign-in is unchanged.
---
