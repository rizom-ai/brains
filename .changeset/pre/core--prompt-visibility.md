---
"@rizom/brain": patch
---

An edited prompt now applies whatever its visibility. A prompt set to Shared or Restricted used to be ignored without a word: the brain treated it as missing and wrote with its built-in default instead, including when a public visitor's request triggered the writing. Visibility now only decides who may read a prompt's text; the brain always uses the prompt it has.
