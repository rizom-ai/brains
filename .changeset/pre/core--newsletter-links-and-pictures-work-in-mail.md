---
"@rizom/brain": patch
"@brains/content-pipeline": patch
"@brains/newsletter": patch
"@brains/utils": patch
---

Links and pictures in a newsletter now work in the mail. Links to entries lead to their page on the site, links within the site have their full address, and pictures are shown, served by the brain at `/newsletter-pictures/<id>`. A draft, an entry without a page or a picture that is not public is there by its words. The plain-text part keeps its paragraphs and gives each link's address. An issue written from posts links to those posts, where it had to guess their addresses before.

Publishing an entry no longer writes the bytes of its pictures into its text, and no longer hands them to the service it publishes to. Both also happened to a picture that is not public.
