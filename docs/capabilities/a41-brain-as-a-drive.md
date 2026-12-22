---
id: A41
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
checkedAt: 0.2.0-alpha.1150 # Pinned fetch review: brain sign-in and client metadata documents connect to the address they checked; this capability's surface is unchanged. Session cookie review: sign-in cookies are bound to the brain's own host, so everyone signs in once more after the upgrade; what this capability offers is unchanged.
---
