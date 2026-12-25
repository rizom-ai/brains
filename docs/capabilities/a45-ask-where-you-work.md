---
id: A45
theme: Find answers and ask questions
title: Ask where you work
# At alpha.1190 shared-place guidance distinguishes account details from saved content.
canDo: "Ask about what is open in front of them: in Studio (side panel, ⌘K, a text selection, a Memory search), in Obsidian or in Neovim"
feature: Studio Ask panel on open Library entries and selection actions, ⌘K for Trusted members; Obsidian and Neovim plugins
# Guide review: applying a field suggestion in Ask is not a guide submission.
packages:
  - "@brains/studio"
  - "@brains/obsidian-plugin"
  - "@brains/neovim-plugin"
bundles: [web]
docs: [docs/studio, docs/drive-and-obsidian]
maturity:
  - part: Studio
    tag: Shipped
  - part: Obsidian and Neovim
    tag: Pilot
    note: installed by hand
checkedAt: 0.2.0-alpha.1201 # A partial room analysis still uses only the room requested. Project conversations read the same account-scoped settings. Contextual project rooms share the same scoped room actions. Room aliases leave contextual Ask separate. Project updates do not resend questions. Ask now opens beside a project. Icon badging does not affect Ask context. Home does not add project members to a prompt. New project chats re-read the saved brief at caller visibility. Landscape Search places results below the field and keeps the Ask handoff limited to saved entries. Portfolio work is a case-study, not a Board project. Project instructions are staged, not sent. Retrying a read sends no new question. Rewrite review targets the Chat selection only. Canvas drafts stay in Chat, outside the Ask panel. Public Ask navigation is separate from the signed-in Ask panel. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Framing review: Studio and the dashboard refuse to be framed by another site; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a linked brain can be removed under Account → Security or by an admin, and brings the person's Matrix account there along; this capability's surface is unchanged. Records can be shared with a named group of people; membership is read at each access. This guide's steps are unchanged. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. The team's room in Chat is a page of its own and changes none of this. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; Ask is unchanged. Connected channels review: in Studio, an admin can connect a team Discord channel to a room under Who is here; what this capability offers is unchanged. Connected Slack channels review: an admin can connect a Slack channel to a room in Studio too; what this capability offers is unchanged. Shared rooms review: in Studio, people can share a room with another team whose brain theirs trusts; what this capability offers is unchanged. Rooms review: fixes to rooms connected to Discord and Slack and to rooms shared with another team; what this capability offers is unchanged. Rooms show mentions, the brain awaited and unanswered invitations; an invitation can be withdrawn and a channel's writer linked in the room (#1920). Comments review: people can comment on a passage of an entry from Studio, Obsidian and Neovim (A60); what this capability offers is unchanged. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged.
---
