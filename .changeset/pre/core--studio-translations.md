---
"@rizom/brain": patch
---

Studio edits a form's translations in place. A form's editor now has a language switch at the top: the original, each language the form is translated into, and Add language. In a language, the same fields show in the same places. Each text shows its original, muted, over a box for its translation, and what is not translated (ids, switches, numbers, scores, kinds) is hidden. The switch counts the texts not yet translated. What is typed is saved into the form's existing `translations` block, in the shape the site already reads: steps by position, questions by id, options by value, and dimensions and outcomes by id. A cleared text is removed, and so is a language left with none. The separate Translations section is gone for types that work this way. A type opts in by declaring, on its translations field, where each text's translation is kept. The site's own metadata declares its title, description, copyright and call to action the same way.
