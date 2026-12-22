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
checkedAt: 0.2.0-alpha.1156 # Pinned fetch review: brain sign-in and client metadata documents connect to the address they checked; this capability's surface is unchanged. Linked brain removal review: each person keeps at least one passkey or linked brain when they remove one; logins, roles and settings are unchanged.
---
