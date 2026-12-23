---
id: A59
theme: Ownership and control
title: Install Studio as an app
canDo: Open Studio in its own window from a desktop or phone and sign in with a passkey
feature: "`studio` (web bundle): installable web app with a retry page and opt-in notifications for Inbox items and Chat approvals"
# Guide review: restored approvals retain both save choices without requiring device notifications.
packages:
  - "@brains/studio"
bundles: [web]
docs: [docs/studio]
maturity: Shipped
note: See Account → Apps & devices for installation and Account → Notifications to enable and test reminders on this device. Inbox reminders are grouped for ten minutes per device. The app icon shows a reminder dot where supported. Requires a connection and a supported browser.
checkedAt: 0.2.0-alpha.1181 # Home reads live project data in the installed app. Project links sync through signed-in continuity, not the app cache. The portfolio rename adds no offline data. Project chat needs an online connection. Reconnection resumes personal sync. Rewrite requests use the normal online conversation. Canvas recovery requires connectivity, not installation. The new mobile navigation applies to the public Dashboard, not the installed Studio. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a linked brain can be removed under Account → Security or by an admin, and brings the person's Matrix account there along; this capability's surface is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; installing Studio is unchanged.
---
