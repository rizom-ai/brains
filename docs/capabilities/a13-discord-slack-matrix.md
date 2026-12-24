---
id: A13
theme: Find answers and ask questions
title: Ask it in Discord, Slack or Matrix
canDo: Query and capture knowledge inside the chat tool they already use; with Matrix, on the brain's own homeserver at its own domain
feature: "`chat` bundle (Discord, Slack, Matrix via the Chat SDK; optional shared accounts in Studio, including multiple independent Discord bots); `matrix` bundle for the brain's own homeserver"
packages:
  - "@brains/chat"
  - "@brains/matrix-server"
bundles: [chat, matrix]
docs: [docs/interface-setup]
maturity:
  - part: Discord
    tag: Production
  - part: Slack
    tag: Shipped
    note: one workspace per brain
  - part: Matrix
    tag: Pilot
checkedAt: 0.2.0-alpha.1195 # Peer cards show the message and recipients and require a specific decision. Studio expands room mentions to joined accounts, excluding brains and doors. Matrix project pickup checks enrollment and live room state. Attachment download review: a Discord or Slack attachment that arrives as a link is downloaded only from a public address; the surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Matrix names review: the bot shows the brain's name and accounts lose the added hearts; chatting is unchanged. Linked brain removal review: a person or admin can remove a linked brain, and linking one brings its Matrix account along; what this capability offers is otherwise unchanged. Encrypted delivery review: messages the brain sends by itself to an encrypted Matrix chat now arrive encrypted; what this capability offers is unchanged. Ready-made chat review: people find their Matrix chat with the brain already open; what this capability offers is otherwise unchanged. Waiting message review: a message that waits behind a running turn is marked, and one that is left out gets a reply; what can be asked and captured is unchanged. Matrix files review: files people send in Matrix chats are read, and generated images and PDFs arrive as Matrix files, encrypted in encrypted chats; Matrix now matches Discord and Slack here. In a shared channel or room the brain keeps to what everyone there may see; restricted content stays in direct messages. This guide's other steps are unchanged. Live Matrix review: a teammate can invite the brain to an ordinary room, it answers there only when mentioned or replied to, someone invited later cannot read what was said before in rooms where the brain has the rights, and an expired approval names nothing; Discord and Slack keep their steps. People's devices review: the brain's device on each Matrix account now stays the same across restarts and runs beside the brain; chatting with the brain is unchanged. Reviewed: the brain now also keeps a room for the whole team on its own homeserver; how it answers in Discord, Slack and Matrix is unchanged. The homeserver's backup now holds the files people sent and can be put back; this capability works as before. Only the status lines in Matrix rooms are gone; this capability works as before. Connected channels review: an admin can connect a team Discord channel to a room in Studio, where messages then go both ways, people keep the rights they have in that channel, and a person can ask the brain to have theirs removed; in channels that are not connected, asking and capturing is unchanged. Connected Slack channels review: an admin can connect a team Slack channel to a room in Studio as well as a Discord channel, and the brain's answer goes where the question was asked; in channels that are not connected, asking and capturing is unchanged. Shared rooms review: a room can also be shared with another team whose brain this one trusts; there each brain says only what both teams may see, and asking elsewhere is unchanged. Rooms review: fixes to rooms connected to Discord and Slack and to rooms shared with another team; what this capability offers is unchanged. Rooms show mentions, the brain awaited and unanswered invitations; an invitation can be withdrawn and a channel's writer linked in the room (#1920).
---
