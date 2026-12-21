---
"@rizom/brain": patch
"@brains/a2a": patch
---

Public A2A questions asked at the same time can no longer spend past the day's answer tokens. Each question now holds `a2a.publicAsks.tokensPerAsk` (150000) of the caller's and the brain's token allowances while it is answered, and the answer settles the hold to the tokens it used. Holds are not kept across a restart, so a brain restarted with answers in flight does not keep refusing questions for the rest of the day. A caller whose answers in progress hold the rest of its allowance is asked to try again once they are answered.
