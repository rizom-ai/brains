---
"@brains/paperstage": patch
"@brains/paperstage-format": patch
"@brains/paperstage-intake": patch
"@rizom/brain": patch
---

Fusuma is renamed Storyfold (the entity type `storyfold`, the capabilities `storyfold`, `storyfold-intake` and `storyfold-answer`, the routes `/storyfolds` and `/storyfold/…`). Storyfold stages are open: a stage is a stylesheet rule, `.storyfold[data-stage="name"]`, that the format or a site's theme defines, setting colour and font tokens and switches the script reads (`--sf-motion`, `--sf-pushed-back`, `--sf-spotlight`, `--sf-flats`); a stage the site does not define plays on paper with a console warning. Threads (`<!-- .thread: from="a" to="b" -->`, `straight` for a line of light) join named layers; `<!-- .screen: view="down|level|up" -->` moves the scene to look into the ground or up into the sky while the words stay put; `depth="back|middle|front"` puts a layer in a plane, so one can be taken out of the middle of the scene; an actor may stand `on` one from an earlier screen; `raise` and `turn` are new moves. A counter's words slide instead of flipping and its heading stays through the turn, and a quoted attribute may hold an apostrophe. Generation knows threads, views and depth.
