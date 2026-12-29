---
"@rizom/brain": patch
"@brains/studio": patch
---

A link to another brain's entry now opens only a web page (`http:` or `https:`). When that brain names any other kind of address, such as a `javascript:` or `data:` one, Studio, the site and the editor plugins refuse it and treat the brain as not answering. Before, Studio opened such an address in a tab that ran with your Studio session.
