---
"@brains/core": patch
"@brains/utils": patch
"@rizom/brain": patch
---

The link conversion (`system_convert-links`) now also converts Markdown links that point at one of the brain's own entries, whether written as `[words](type:id)`, as a page path like `/docs/some-page`, or as a full address on the brain's own site. Each becomes `[[type/id|words]]`, keeping its words and any heading. Links to other brains and other sites stay as written. As before, the first call only reports what it would change, and nothing is written until it is confirmed.
