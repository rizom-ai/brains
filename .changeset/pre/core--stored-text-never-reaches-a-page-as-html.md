---
"@rizom/brain-ui": patch
"@brains/topics": patch
"@brains/paperstage-format": patch
---

A topic's page shows the topic's Markdown as headings, lists and links instead of its source, and a script in the topic's text no longer runs on the site. The same holds for decks: a script in a Mermaid diagram, in a slide's `data-notes` or behind a slide as `data-background-iframe` no longer runs. Diagrams draw as before, notes show as text, and a slide can still frame a web page. A paperstage whose `actionHref` is a `javascript:` or `data:` address shows no action.
