---
"@rizom/ops": patch
---

The provider key migration checks every file before it writes the first, and one that was stopped halfway is finished by running it again. An age key that is not valid is no longer printed in the error, nor in the log of a deploy.
