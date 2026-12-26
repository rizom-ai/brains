---
"@rizom/brain": patch
"@brains/matrix-server": patch
---

The Matrix room a brain keeps with a trusted peer brain is now encrypted, like the other rooms the brain makes. Until now it was not. Encryption goes on once both brains' bots hold keys, which needs `BRAIN_ENCRYPTION_KEY` on both; until then the room goes on unencrypted as before, and the log names the peer it waits for. A room that exists already is turned over by itself within about a minute of both being ready. What was said there before stays readable as it was. Each brain does this for the room it keeps, so update both. Matrix cannot turn encryption off again: a brain that later loses its key can no longer take part in the room.

Trusting a peer again while its bot is still in the room now works. Until now the homeserver's refusal to invite it twice stopped the rest, so the brain did not join the room the peer keeps for it.
