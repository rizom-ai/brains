---
"@brains/portfolio": patch
"@brains/entity-service": patch
"@brains/guide": patch
"@brains/reference": patch
"@brains/topics": patch
"@brains/studio": patch
"@brains/dashboard": patch
"@brains/site-atlas": patch
"@brains/site-professional": patch
"@brains/site-organization": patch
"@rizom/brain": patch
---

Rename the portfolio entity to `case-study` and move existing portfolio rows and search indexes without rewriting their bodies. Before upgrading a content checkout, move `project/` to `case-study/` and update typed references. Sites can set the `case-study` display to `label: Project` and `pluralName: projects` to keep existing public paths. This does not rename the Board's `projects` grouping or the published AT Protocol collection.
