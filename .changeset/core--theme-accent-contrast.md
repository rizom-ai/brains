---
"@brains/theme-rizom": patch
"@brains/docs-chrome": patch
"@rizom/brain-ui": patch
"@rizom/brain": patch
---

Words on colored buttons and small colored labels meet WCAG AA contrast (4.5:1):

- In the Rizom theme's dark mode, words on the bright amber (the public dashboard's Ask button, Studio's buttons, forms) are dark instead of white. In light mode the amber is a shade deeper, so white words on it and amber text on paper both read clearly.
- The docs pages' main button sets its words in the theme's ink for the accent instead of always white, which was hard to read on a bright accent.
- A site footer's column labels use the full accent color instead of a faded one.
