---
"@brains/agent-discovery": patch
"@brains/knowledge-map": patch
"@rizom/brain-ui": patch
"@rizom/brain": patch
---

Names on the agent map and the knowledge map site sections are readable at every screen width.

- The names on both maps used to shrink with the map: on a phone they were 3 to 5 pixels tall, and on a wide screen 5 to 8. They now render at the site's small text size, never below 11 pixels, on a phone, a tablet and a desktop. This needs no script.
- On a narrow screen, a name that does not fit is left off the map, not shrunk or set over another name. The map's tooltips and the agents page still carry every agent's name.
- A topic's name on the knowledge map sits on its own territory, not beside a neighbor's.
- The knowledge map's key moves under the map as text, in the same size, and wraps on a narrow screen.
