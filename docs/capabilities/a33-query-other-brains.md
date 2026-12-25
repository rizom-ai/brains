---
id: A33
theme: Connecting brains to each other
title: Query other brains
canDo: Review the message and recipients in Studio Chat before asking another Brain or several approved Brains, see who answered, or search connected Brains’ public entries from the editor
feature: A2A protocol + `discovered → approved → callable` lifecycle; `network_ask`
packages:
  - "@brains/a2a"
  - "@brains/agent-discovery"
bundles: [core]
docs: [docs/connect-brains, docs/agent-discovery]
maturity: Shipped
note: real links exist, all between Rizom's own brains so far
checkedAt: 0.2.0-alpha.1204 # A network question picks among the contacts the asker may see, those saved as Shared or Restricted included, and names no other. A named contact is not a request to broadcast. A timed-out skill update leaves existing routing skills intact. Recipient review applies across agent transports; anonymous guest questions stay local. Clarify the remote target before connecting; recipient review is unchanged. Subject skills take precedence over biography and generic runtime tools. Viewing an approved peer's excerpts makes no query to that peer. Network styling does not change peer approval or query review. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Peer address review: a message to another brain goes only to the address its name was checked public at as the message is sent; review and approval are unchanged.
---
