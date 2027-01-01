---
id: A25
# Local preview review at alpha.1203: the preview framed in Studio on localhost signs in with a frame-bound cookie; each person's identity is unchanged.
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
checkedAt: 0.2.0-alpha.1339 # Sign-in pages review: only how the sign-in and setup pages look changed; logins, roles and settings are unchanged. Interrupted steps review: logins, roles and settings are unchanged. Sign-in review: a passkey is stored only with the setup it completes, and cancelling an invitation leaves someone who is already in active; logins, roles and settings are unchanged. A record names the groups it is kept for, and their access follows from the names. Read access given to one person is unchanged. Multiple processes retain one signing identity per purpose. Pinned fetch review: brain sign-in and client metadata documents connect to the address they checked; this capability's surface is unchanged. Linked brain removal review: each person keeps at least one passkey or linked brain when they remove one; logins, roles and settings are unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. Shared rooms review: brains can list the teams they trust, so people can share a room with them; what this capability offers is unchanged. Joining through a brain review: someone invited can use a brain they already have instead of creating a passkey, and signs in through it from then on; roles and access are given as before. Invitation link review: the link of an invitation is no longer shown to a browser that did not start the sign-in through another brain; what this capability offers is unchanged. An approval sent twice or too late is asked again, never granted. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Bounded sign-in review: starting a sign-in through another brain, and reading a sending brain's keys, are limited in how often they may happen; what this capability offers is unchanged. Matrix accounts review: an account an admin attaches under People is invited by its Matrix ID, not its label; what this capability offers is unchanged. Connection revocation review: revoking all sessions, a connection or a linked brain now also ends the access token a client already holds; what this capability offers is unchanged. Replaced setup link review: the operator can end a first setup link that was mailed and never arrived with a command on the machine, and the log says one was mailed; what this capability offers is unchanged.
---
