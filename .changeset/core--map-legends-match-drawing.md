---
"@brains/dashboard": patch
"@brains/operator-view-react": patch
"@rizom/brain": patch
---

The public dashboard's map legends now show exactly the mark each map draws. Each legend marker is drawn from the same definition the map draws with, instead of being guessed from the entry's wording:

- Knowledge map: "High signal" is the hollow ring the map draws, not an amber dot, and "Background" is the small faint dot, not a ring. Published, Skill and Topic zone keep their marks, now at the map's relative sizes.
- Agent proximity map: "Pending review" is the purple circle the map draws, not an amber dot. "Second-order sighting" is the purple diamond. "Archived" is faded as on the map. "Constellation" is new in the legend, and "Other agents" appears when an agent with another status is on the map.
