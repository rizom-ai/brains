---
"@brains/agent-discovery": patch
"@brains/dashboard": patch
"@brains/operator-view-react": patch
"@rizom/brain-ui": patch
"@rizom/brain": patch
---

The agent and knowledge maps can be used without seeing the drawing or holding a mouse.

- Under the agent map, on the dashboard and on the site, a "List of agents" button opens a list of every agent the map draws, nearest first, with its status (approved, pending review, archived, or a sighting and who introduced it), its kind, its distance and its constellation.
- On a phone, the dashboard's maps can be scrolled sideways from the keyboard: Tab reaches the map, which shows a focus ring, and the arrow keys pan it. Where a map fits its card, Tab passes it by.
- The agents on the map no longer take keyboard focus one by one inside the drawing, where a screen reader could not name them. Pointing at or tapping an agent still shows its details.
- On a site with no theme, the agent section's button and accents use a darker amber, so the button's text is easy to read.
- On the site, the agent map is drawn as a block again, without a few pixels of extra space under it.
