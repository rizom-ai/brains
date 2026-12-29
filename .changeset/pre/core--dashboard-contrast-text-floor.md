---
"@brains/dashboard": patch
"@brains/console-theme": patch
"@brains/operator-view-react": patch
"@brains/agent-discovery": patch
"@rizom/brain": patch
---

The public dashboard is easier to read. Muted text is darker on paper and lighter on the dark climate, so it now meets the WCAG AA contrast minimum on every background the default console theme draws, including the footer, map labels and stat labels. No text that carries meaning is smaller than 11px any more: header buttons, tab counts, card labels, stats, table heads, status badges, map summaries, legends and the footer all grew to the floor. Map labels are sized for the scale the map is drawn at, so they stay 11px on a phone or tablet. A label that would then collide with another, or with the words laid over the map, is hidden instead of shrunk; the territory list, legend and tooltips beside each map still name everything. Studio screens that share these components and the default theme pick up the same darker muted text and larger small labels.
