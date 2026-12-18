---
"@rizom/brain": patch
---

A brain describes itself more fully to the brains it trusts. Besides its public skills, it derives shared skills from its shared topics, and serves them to trusted peers on a fuller Agent Card (`agent/getAuthenticatedExtendedCard`); everyone else gets the public card. It also asks the peers it approved for their fuller cards and keeps what they show it as runtime state, never in the agent file: `network_ask` uses those skills to pick peers for trusted and admin askers, and the agent network widget lists them for the same people.
