---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

What the brain was doing in Matrix when it stopped is picked up again, and two brains side by side no longer do it twice.

- The brain's own account keeps its encryption when the brain stops while setting it up. A brain whose encrypted chat stayed off for that reason gets it back at the next start.
- An invitation from another team can still be answered when the brain stopped before anyone came in.
- A Discord or Slack channel connects to one room, also when two rooms ask for it at once.
- Someone you take out of a connected channel's room stays out when they ask for that themselves at the same moment.
- Your ready-made chat with the brain is made once, however long making it takes.
- Approving a new device goes on when a message to it is lost, instead of waiting for the five minutes to run out.
