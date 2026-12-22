---
id: A25
theme: Multiple people on one brain
title: A separate identity per person
canDo: Give each person their own login, role and personal settings
feature: "`shell/auth-service` runtime auth database, multi-user boundaries, invitations"
packages:
  - "@brains/auth-service"
bundles: [web]
docs: [docs/studio, guides/team]
maturity: Shipped
note: less mileage than the single-user path
checkedAt: 0.2.0-alpha.1150 # Pinned fetch review: brain sign-in and client metadata documents connect to the address they checked; this capability's surface is unchanged. Session cookie review: sign-in cookies are bound to the brain's own host, so everyone signs in once more after the upgrade; what this capability offers is unchanged.
---
