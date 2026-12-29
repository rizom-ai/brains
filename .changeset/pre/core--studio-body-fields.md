---
"@rizom/brain": patch
---

Studio edits fields that a type's file keeps in its body, not its header, and Site Info's translations are now edited in place. A stored form can name the body fields an editor should present beside the header. Studio reads their values from the stored file, and on save the type writes them back into its body, with the header and the rest of the file left as they were. A field left out of a save is removed, as a cleared header field is. Site Info presents its section blurbs and translations this way, so its editor gets the language switch: the copyright and call to action show their original over the translation, and saving changes only the translated line in `site-info.md`. A refused translation now says which language and text above the fields. In a language, a text with no original no longer leaves an empty place in the editor.
