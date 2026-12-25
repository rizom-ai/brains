---
id: A41
# Local preview review at alpha.1203: the preview framed in Studio on localhost signs in with a frame-bound cookie; Drive access is unchanged.
theme: Capture and retain what people know
title: Open the brain as a drive
canDo: Open and edit the brain's files in Finder, Explorer or a file manager; every save gets the same checks and permissions as a Studio edit, and a save over a newer version is kept as a conflict in the Inbox
feature: WebDAV drive (`/dav`, web bundle), app passwords, `conflict` entity
packages:
  - "@brains/webdav"
  - "@brains/auth-service"
  - "@brains/conflict"
bundles: [web, core]
docs: [docs/drive-and-obsidian]
maturity: Shipped
checkedAt: 0.2.0-alpha.1233 # Groups in the file review: a record names the groups it is kept for in its own file and group access follows that; what this capability offers is otherwise unchanged. A file created on the drive by someone without the publish right starts as Shared; setting it to public is refused for them. A member sees, opens, finds and saves the records kept for their groups on the drive; creating, deleting, renaming and replacing a file there stay refused, and nobody else sees them. Drive credentials and authorization remain separate from signing keys. Pinned fetch review: brain sign-in and client metadata documents connect to the address they checked; this capability's surface is unchanged. Linked brain removal review: removing a linked brain also ends the person's app passwords, so the drive asks for a new one; the drive is otherwise unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. Shared rooms review: brains can list the teams they trust, so people can share a room with them; what this capability offers is unchanged. Invitation link review: the link of an invitation is no longer shown to a browser that did not start the sign-in through another brain; what this capability offers is unchanged. Comments review: people can comment on a passage of an entry from Studio, Obsidian and Neovim (A60); what this capability offers is unchanged. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged. An approval sent twice or too late is asked again, never granted. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Bounded sign-in review: starting a sign-in through another brain, and reading a sending brain's keys, are limited in how often they may happen; what this capability offers is unchanged. Matrix accounts review: an account an admin attaches under People is invited by its Matrix ID, not its label; what this capability offers is unchanged. Connection revocation review: revoking all sessions, a connection or a linked brain now also ends the access token a client already holds; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
