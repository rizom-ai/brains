---
"@rizom/brain": patch
---

New forms in Studio can start from a ready-made form. With the contact or quiz package installed, Library → Forms → New offers a contact form (name, email and message, delivered to your Inbox) and a short scored quiz with results on its thanks page, beside an empty form. The chosen form opens filled in, with its own path, and saves as it is. Any package can offer such starters for a type through the new `entities:starters` contract, and Studio offers them for that type's New. Studio also no longer refuses to save a form whose optional report is left out: an optional group of fields asks for none of them until one is filled in.
