---
"@rizom/brain": patch
"@brains/faq": patch
"@brains/content-formatters": patch
---

A FAQ answer can hold a block of `key: value` lines between `---` rules, a line underlined with `---` or `===`, a `---js` line or a line opening with `\#`, and reads back as written. Before, such an answer was refused when saved as a whole file, or stored by a text update and then could not be read, which also stopped every later source rename from updating the other FAQs. A save whose FAQ would not read back as written, such as an answer that leaves a code fence open, is now refused with a message saying so. A FAQ that still cannot be read is skipped, and logged, when a cited entry is renamed, and left out of the Inbox list, instead of stopping both for every other FAQ. Other structured bodies (seminars, quizzes, SWOT assessments, site info, profiles, projects, playbooks) read such lines in a field as text too.
