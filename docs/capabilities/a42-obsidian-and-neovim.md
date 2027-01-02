---
id: A42
theme: Capture and retain what people know
title: Work from Obsidian or Neovim, offline
canDo: Keep a local vault or folder in step with the brain, and from the editor ask the brain, see related notes and search, also across connected brains, link to the entries of connected brains, publish an entry, comment on a passage and settle conflicts
feature: Rizom Brain plugin for Obsidian, Rizom Brain for Neovim, `brain vault`
packages:
  - "@brains/obsidian-plugin"
  - "@brains/neovim-plugin"
  - "@brains/vault-sync"
  - "@brains/webdav"
bundles: [web]
docs: [docs/drive-and-obsidian]
maturity: Pilot
note: installed by hand; not yet in Obsidian's community directory
checkedAt: 0.2.0-alpha.1361 # Small sync and storage faults review: a damaged file of app passwords stops brain vault instead of being written anew; the plugins work as before. Overlapping writes review: a renamed and edited file waits for its rename instead of going up as a second entry, and a run says it is retrying until everything was compared. Groups in the file review: a record names the groups it is kept for in its own file and group access follows that; what this capability offers is otherwise unchanged. Group rights review: making an entry public takes the publish right, and group rights per type apply where members write; what this capability offers is otherwise unchanged. Group records review: a member finds the records kept for their groups where they work; what this capability offers is unchanged. Comments review: people can comment on a passage of an entry from Studio, Obsidian and Neovim (A60); what this capability offers is unchanged. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Comment suggestions in editors review: suggested comments show in the Obsidian plugin and in Neovim, with add and dismiss (A60); what this capability offers is unchanged. Kept entries (2026-12-25): the Inbox says when applying a lost edit takes a public entry off the site, and a drive save that would is refused in words. The rest is unchanged. Kept words review: what this capability offers is unchanged.
---
