---
"@rizom/brain": patch
---

A site's page can have its words live in the brain. For a page that says so (`copy: "brain"` on its route), each section's default text is written to the brain once, as `site-content/<route>/<section>.md`, when its startup content has settled. From then on the brain's text is the only one the page is built from: a release of the site never changes it, and a text the owner deletes leaves its section out instead of bringing the default back. A saved text that does not fit its section stops the build, naming the section, where a section without a default used to be dropped from the page without a word; this holds for translated pages too.
