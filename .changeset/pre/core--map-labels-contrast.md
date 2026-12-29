---
"@brains/agent-discovery": patch
"@brains/console-theme": patch
"@brains/dashboard": patch
"@brains/knowledge-map": patch
"@brains/operator-view-react": patch
"@brains/theme-base": patch
"@rizom/brain": patch
---

Every name on the agent and knowledge maps is easy to read, in light and dark mode, in every theme.

- Each name on a map now sits on a thin outline in the color of the ground behind it, so a glow, a mist, a ring or a thread passing underneath no longer makes it hard to read.
- On the agent proximity map site section, agent names, ring distances and second-order sightings used to be drawn in see-through ink. They now use the theme's own text colors.
- A second-order sighting's name is no longer half-faded. It is set one step quieter than the name of an agent the brain has met, still easy to read, and its mark stays the half-light dot the map's key shows.
- Ring distances on the agent map are drawn above the threads and glows that cross them.
- Constellation and topic territory names use the secondary color as text: on the public dashboard it is pulled slightly toward the text color, so it reads on the map's ground in every theme.
- The knowledge map's key is no longer faded: its names use the theme's muted text color.
