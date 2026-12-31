---
"@brains/job-queue": patch
"@brains/plugins": patch
---

When somebody writes in an entry while the brain is still generating it, the generation is no longer tried three more times. The entry says in plain words why the brain left it alone, without its internal name.
