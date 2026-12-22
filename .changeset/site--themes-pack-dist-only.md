---
"@rizom/theme-books": patch
"@rizom/theme-default": patch
"@rizom/theme-rizom-ai": patch
"@rizom/theme-thefourth": patch
---

The four theme packages no longer ship their `src/` folder. Their exports resolve only to `dist`, so those files could not be imported, and a site build reads a theme only as the CSS string `dist` exports.
