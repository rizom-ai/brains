---
"@rizom/brain": patch
---

Translations are language versions of an entry. A form or the site's info in another language is now a file next to it, such as `form/brand-test.zh-TW.yaml` or `site-info/site-info.zh-TW.yaml`, holding only the translated text in the entry's own shape: steps, questions, options and outcomes are matched by their ids, never by position. On start, a brain moves each form's and site-info's old `translations` block into these files once and gives form steps ids; forms and sites are served in every language as before. Every site now includes the `translation` type that stores them, kept out of search and the Library.

An entry's language versions are deleted with it, and follow it when its visibility changes.
