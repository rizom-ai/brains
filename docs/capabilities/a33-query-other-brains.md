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
note: On sites with consultation enabled, an active local account can also review a public question and all suggested recipients on Ask before sending once. Guest turns cannot send.
checkedAt: 0.2.0-alpha.1333 # Declared states review: a contact set back to discovered can no longer be asked, and a question delivered twice is answered once; reviewing before sending is unchanged. A named contact is not a request to broadcast. A timed-out skill update leaves existing routing skills intact. Recipient review applies across agent transports; anonymous guest questions stay local. Clarify the remote target before connecting; recipient review is unchanged. Subject skills take precedence over biography and generic runtime tools. Viewing an approved peer's excerpts makes no query to that peer. Network styling does not change peer approval or query review. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Peer address review: a message to another brain goes only to the address its name was checked public at as the message is sent; review and approval are unchanged. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Failed turn review: a turn or approved action that fails says so without the error, which is logged; what this capability offers is unchanged. Entries from a shared copy review: an entry the brain writes from what another brain shared or answered stays in this brain, off public pages and out of published posts, until an admin allows it; what this capability offers is otherwise unchanged. A name lookup needs a clear match before proposing contact. Public asker review: a question from someone with Public access goes out unsigned and is answered from public content; asking, reviewing and sending are unchanged.
---
