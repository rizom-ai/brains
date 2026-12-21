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
checkedAt: 0.2.0-alpha.1135 # Matrix page review: the Matrix page is a section of Account, not a Brain page; your account, keys, device approval and linked accounts are unchanged.
---
