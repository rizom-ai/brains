---
"@brains/agent-discovery": patch
"@brains/dashboard": patch
"@brains/operator-view-react": patch
"@rizom/brain": patch
---

Archived agents are readable again, on a site's agents page and on the agent maps.

- Agents page: archived cards used to be faded, which left the name, domain and description too faint to read comfortably. Archived cards now keep full-strength text and are marked instead with an "Archived" chip in the card's top corner, a dashed border and the page background in place of the card fill, so they still stand apart from connected agents.
- Agent maps (the dashboard's Network tab and the agent proximity map site section): an archived agent's name used to fade along with its mark until it was barely visible. The faint trace that marks an archived agent stays, matching the map's key, but the name now keeps full contrast and is set in italic so it still reads as archived.
