---
"@rizom/brain": patch
---

New forms in Studio can start from a ready-made form. With the contact or quiz package installed, Library → Forms → New offers a contact form (name, email and message, delivered to your Inbox) and a short scored quiz with results on its thanks page, beside an empty form. The chosen form opens filled in, with its own path, and saves as it is. The ⌘K palette offers the same starters, as "New form: …" beside "New form". Any package can offer starters for a type through the new `entities:starters` contract, and Studio offers them wherever that type can be created. Studio also no longer refuses to save a form whose optional report is left out: an optional group of fields asks for none of them until one is filled in.
