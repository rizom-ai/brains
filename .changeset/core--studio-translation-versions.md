---
"@rizom/brain": patch
---

Studio translates an entry through its language versions. Any type that marks translatable texts gets a language switch listing the entry's versions: in a language, each text shows its original above an input for its translation, everything else is hidden, and lists keep their shape. Saving writes each changed version as the file next to the entry, such as `form/brand-test.zh-TW.yaml`, and deletes a version left with no text; a version the brain refuses is named under the switch. A step, question or option added in Studio gets an id of its own, so its translations stay matched to it. Language versions are not listed in Studio as entries of their own.
