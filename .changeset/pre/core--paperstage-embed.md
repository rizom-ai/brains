---
"@rizom/brain": patch
---

A published or unlisted paperstage can be put on any website. Embed, under the player's ⋯ next to Download, opens a sheet with the HTML to paste, a Copy button and a live 16:9 preview. The first choice is an iframe of `/embed/<slug or key>`, which plays the stage alone with its own controls and a small "Made with Paperstage" link back. Any site may frame it, it sets no cookies and it keeps at the edge. The second is the paperstage library's script from a CDN, with a `<div data-paperstage-src>` naming `/embed/<slug or key>.md`. That address serves the talk's markdown to any site, with each picture at its whole address. Paperstage 0.13.0.
