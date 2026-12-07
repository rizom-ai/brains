---
"@brains/site-engine": patch
"@brains/site-composition": patch
"@brains/contracts": patch
"@brains/forms": patch
"@brains/decks": patch
"@rizom/brain": patch
---

A site's `themeMode` can be `system`: its pages follow each visitor's own light or dark preference (and its changes) until the visitor picks one with the theme switch. The markup still states a theme, dark until the script settles it before paint; a form's own page follows the visitor the same way, and a deck carousel, an image with no visitor to follow, is drawn dark.
