---
id: A26
theme: Multiple people on one brain
title: Passkey login + admin console
canDo: Sign in with a passkey or through your own brain, and manage people, invitations, peers and an access trail from Studio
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
checkedAt: 0.2.0-alpha.1181 # Carriers come from the assignable roster without changing roles. Testing notifications reads the signed-in device binding without rotating it. Project navigation requires a signed-in account. The new portfolio label does not change sign-in. Projects reuse signed-in Studio and Chat. A real signed-in session exercises the HTTPS proxy. Selection review uses the signed-in editor. Recovery requires the same signed-in account. Sign in moved into the public menu. Appearance remains admin-only. Chat playbooks are restricted admin drafts. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: a person can also sign in through a brain they linked, from the login page; Account → Security lists linked brains and the brains they sign in to. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a person removes a linked brain under Account → Security, an admin on the People page; it ends their sessions, Claude connections and app passwords, and the only way in stays. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; Connections stays admin-only and a link needs the Admin's own sign-in.
---
