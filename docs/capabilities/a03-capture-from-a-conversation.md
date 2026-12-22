---
id: A3
theme: Capture and retain what people know
title: Capture from a conversation
canDo: Sit with someone, talk through what they know, and have the brain turn that conversation into saved, searchable notes
feature: Chat + `system_create` (text, URL, upload, prior reply); Studio Home saves a note for the selected audience without sending it to Chat and keeps the save result across navigation. Team Studio starts new notes at Shared. Find them under Library → Your content → Notes.
# Guide review: Save only captures a separate note without submitting it for an outcome check.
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
checkedAt: 0.2.0-alpha.1151 # Related reading is not captured as FAQ evidence. Chat capture is unchanged. Accepting a rewrite edits only the draft. Canvas recovery creates no saved entry. The public overview does not change how Studio saves conversations. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Update review: a replacement leaves brain-owned fields as stored. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Generated note review: a generated body that opens with a `---` line stays the note's text; this capability's surface is unchanged. Attachment download review: a chat attachment that arrives as a link is downloaded only from a public address; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Process hand-over review: the job worker can ask the web process to encrypt one Matrix message and nothing else; what this capability offers and who may use it are unchanged. Ready-made Matrix chat review: the brain opens a person's direct chat with its bot for them; what they can do in a chat is unchanged.
---
