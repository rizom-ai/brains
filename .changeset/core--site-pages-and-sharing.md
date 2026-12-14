---
"@rizom/site": patch
"@brains/site-engine": patch
"@brains/site-composition": patch
"@brains/site-builder-plugin": patch
"@brains/http-host": patch
"@brains/forms": patch
"@brains/paperstage": patch
"@brains/paperstage-intake": patch
---

Let a site publish no pages for an entity type (`pages: false`) and name a type's index page (`index.title`, `index.description`). Describe an entry's page with its own description, give every page an absolute canonical URL and an `og:url`, home included, and answer `HEAD` on a page only a `GET` route serves. A form's thanks page now shows only after a post, and a form whose posts open a page of their own has none. Paperstage's home talk can carry the ways out its site names, the gallery leaves out the home talk, names each date once and starts a card's opening before it comes into view, and the editor's page is titled "Write a talk — Paperstage".
