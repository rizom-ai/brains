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
checkedAt: 0.2.0-alpha.1151 # Attachment download review: a Discord or Slack attachment that arrives as a link is downloaded only from a public address; Matrix attachments are not read; the surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Encrypted delivery review: what the brain sends unasked to an encrypted Matrix room is encrypted, or not sent; asking in chat is unchanged. Matrix names review: the bot shows the brain's name and accounts lose the added hearts; chatting is unchanged. Ready-made Matrix chat review: the brain opens a person's direct chat with its bot for them; what they can do in a chat is unchanged.
---
