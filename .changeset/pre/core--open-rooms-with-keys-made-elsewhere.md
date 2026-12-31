---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/matrix-server": patch
"@brains/studio": patch
---

Your team's rooms can now open in Studio when Element or another Matrix app made the keys to your messages first. Until now Studio only said that the rooms open in that app. The notice now links to Account → Matrix, where you enter the recovery key that app gave you, or start over with new keys if you no longer have it. After starting over, your Matrix app asks you to confirm it again. Once you do, the older messages it can read open in Studio too.

After a restart of the brain, the Everyone room is in the list at once instead of after up to a minute.
