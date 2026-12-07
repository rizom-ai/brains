---
"@brains/dashboard": patch
"@brains/operator-view-react": patch
"@brains/agent-discovery": patch
"@brains/knowledge-map": patch
"@brains/contracts": patch
"@rizom/brain": patch
---

Map legends now show exactly the marks each map draws. Each legend marker is drawn from the same definition the map draws with, instead of being guessed from the entry's wording:

- Dashboard knowledge map: "High signal" is the hollow ring the map draws, not an amber dot, and "Background" is the small faint dot, not a ring. Published, Skill and Topic zone keep their marks, now at the map's relative sizes.
- Dashboard agent proximity map (when no network widget draws it): "Pending review" is the purple circle the map draws, not an amber dot. "Second-order sighting" is the purple diamond. "Archived" is faded as on the map. "Constellation" is new in the legend, and "Other agents" appears when an agent with another status is on the map.
- Network tab's agent map: the key draws the map's own marks instead of text symbols (lit bulbs for a person, a team and an organization, the faint trace of an archived agent), and now also lists pending review, second-order sightings and constellations.
- The knowledge map drawn by the knowledge-map plugin: its legend lists the same categories as the dashboard's (Published, Skill, High signal, Background, Topic zone), each drawn with the plugin's own mark. Background marks were missing, published lacked its bright core, and the topic border was drawn dashed where the map draws a faint line.
