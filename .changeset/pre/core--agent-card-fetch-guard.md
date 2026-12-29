---
"@rizom/brain": patch
"@brains/agent-discovery": patch
"@brains/a2a": patch
"@brains/plugins": patch
"@brains/utils": patch
"@brains/ai-evaluation": patch
---

Your Brain now fetches another brain's Agent Card, signing key and directory only from a public address. A host on a private, loopback or link-local address is refused, and so is a name that resolves to one or a redirect that points to one. A link to another brain's entry is checked when it is saved, and again each day, only when you are connected with that brain, so text a visitor sends through a form no longer makes your Brain contact anyone. A directory scan checks and saves at most 100 new agents, and reads at most 100 entries from each peer's directory.
