---
"@rizom/site": patch
"@rizom/site-paperstage": patch
---

A site can place a plugin's template in one of its own section namespaces by listing it in `externalTemplates`, such as `paperstage:paperstage-detail` on a site whose sections are `paperstage:`. Any other unknown name in the site's own namespaces is still rejected as a typo. The Paperstage site lists the paperstage plugin's detail template, so a brain boots it again instead of refusing it as not a valid site package.
