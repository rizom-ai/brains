---
"@brains/studio": patch
"@brains/app-ui-react": patch
"@brains/operator-view-react": patch
"@brains/dashboard": patch
"@brains/agent-discovery": patch
"@rizom/brain": patch
---

Opening Ask beside an entry no longer rebuilds the editor, so the writing keeps its cursor, scroll and undo history. Ask now puts the cursor in its message box when you open it, and gives focus back to the Ask button when you close it. A dropdown's hint in an entry's fields now shows below it, as other fields' hints do. On the dashboard, the empty network message, the topic list's numbers and counts, and the network map's key are easier to read, and screen readers read each map label once.
