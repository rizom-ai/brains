---
id: A3
theme: Capture and retain what people know
title: Capture from a conversation
canDo: Sit with someone, talk through what they know, and have the brain turn that conversation into saved, searchable notes
feature: Chat + `system_create` (text, URL, upload, prior reply); Studio Home saves a note for the selected audience without sending it to Chat and keeps the save result across navigation. Team Studio starts new notes at Shared. Find them under Library → Your content → Notes.
# Guide review: Save only captures a separate note without submitting it for an outcome check.
# Ask review at alpha.1181: looking for a requested source does not capture search hits as notes.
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
checkedAt: 0.2.0-alpha.1181 # Project pages read saved work, not unsaved conversation drafts. Starting project chat stages a draft only. The split Search layout leaves capture and its drafts alone. Checking chat requests for Board comments does not change note capture. Case study creation uses the existing approval flow. Project bookmarks do not capture entries. Sync retries do not resend messages. Corrected guest links are recorded without adding evidence. Related reading is not captured as FAQ evidence. Chat capture is unchanged. Accepting a rewrite edits only the draft. Canvas recovery creates no saved entry. The public overview does not change how Studio saves conversations. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Update review: a replacement leaves brain-owned fields as stored. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Generated note review: a generated body that opens with a `---` line stays the note's text; this capability's surface is unchanged. Attachment download review: a chat attachment that arrives as a link is downloaded only from a public address; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a person or admin can remove a linked brain, and linking one brings its Matrix account along; what this capability offers is otherwise unchanged. Encrypted delivery review: messages the brain sends by itself to an encrypted Matrix chat now arrive encrypted; what this capability offers is unchanged. Ready-made chat review: people find their Matrix chat with the brain already open; what this capability offers is otherwise unchanged. Waiting message review: a chat message left out while the brain was busy is now answered with a notice; what this capability offers is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. Matrix chats now read and send files, encrypted rooms included. This guide's other steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. Earlier answer review: besides the latest answer, one named by its opening words is saved as the note, and never another in its place. Edit matching review: a small edit to a saved note matches the text the brain reads, and a reply asks for confirmation only when there is an approval to give. The team's room in Chat is a page of its own, for Trusted and Admin, and changes none of this. Only the status lines in Matrix rooms are gone; this capability works as before. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; capturing is unchanged.
---
