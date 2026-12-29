---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/a2a": patch
"@brains/ai-evaluation": patch
---

A message to another brain, and a one-shot request such as asking a peer for a shared entry or its trusted skills, now goes only to an address checked public as it is sent. The peer's host is looked up once for the request, every address it names is checked, and the connection is made to that address, with the host's name kept for the Host header and for the TLS certificate check. A peer whose name answered a public address while its Agent Card was checked and a private one when the message was sent is refused with "resolved to a non-public address" instead of being reached, and the refusal is not retried. Eval peers are answered at the address their names resolve to.
