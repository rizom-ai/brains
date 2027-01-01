---
"@brains/forms": patch
"@brains/paperstage": patch
"@brains/paperstage-intake": patch
"@rizom/brain": patch
---

A Paperstage talk can only be claimed from the browser it was made in. Before, anyone who had its link could claim it with their own email, rewrite it and take it out of the gallery, and a talk's page in the gallery carried the key of that link.

- The claim form refuses any other browser and says where to claim instead.
- A talk that was claimed before this version stays with the first email it was claimed with. Later claims on it no longer give access, until the browser it was made in claims it again.
- That browser edits it as before, without signing in.
- A talk's page on the site names it by its slug. The site is built again when the brain starts, which takes the keys off pages built before.

A claim form kept in content needs the optional text field `made`, which the page fills in itself. Without it the form is left out, and the built-in one is served.
