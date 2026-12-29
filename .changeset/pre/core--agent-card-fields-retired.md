---
"@rizom/brain": patch
---

An agent's file no longer carries its ATProto card refresh state: `cardCid`, `cardLastError`, `cardFailureCount`, `cardUnavailableAt` and `cardStaleAfter` are retired fields. An agent file that still has them imports as before and is written back without them on the next start. The card refresh keeps its state in the brain's runtime state, as it has since those fields stopped being written, and no longer starts an agent's record from the fields in its file.
