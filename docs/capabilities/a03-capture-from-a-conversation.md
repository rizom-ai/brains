---
id: A3
theme: Capture and retain what people know
title: Capture from a conversation
canDo: Sit with someone, talk through what they know, and have the brain turn that conversation into saved, searchable notes
feature: Chat + `system_create` (text, URL, upload, prior reply); Studio Home saves a note for the selected audience without sending it to Chat and keeps the save result across navigation. Team Studio starts new notes at Shared. Find them under Library → Your content → Notes.
packages:
  - "@brains/core"
  - "@brains/chat"
  - "@brains/note"
  - "@brains/studio"
bundles: [core, chat, web]
docs: [docs/content-management]
maturity:
  - part: one person capturing
    tag: Production
  - part: several people, with a who-added-what record
    tag: Pilot
# Guide review: Save only captures a separate note without submitting it for an outcome check.
checkedAt: 0.2.0-alpha.1124 # Account review: Home capture and saved-note receipts stay separate from profile forms.
---
