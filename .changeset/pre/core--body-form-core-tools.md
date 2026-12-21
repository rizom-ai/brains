---
"@rizom/brain": patch
"@brains/ai-service": patch
"@brains/core": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/site-engine": patch
"@brains/content-pipeline": patch
"@brains/profile": patch
"@brains/studio": patch
"@brains/conversation-memory": patch
---

An entry whose body opens with a `---` line (a block of `key: value` lines, a horizontal rule, a `---js` line or an empty `---` pair) is no longer read for a header when it is read as its body. Before, `system_create` from an entry, search excerpts, cited answers and Studio cards cut that block; its `title:` named the entry in embeddings, wiki links, related entries, Studio's Home and History and the site's page titles; and a `---js` line made embedding, link conversion, route generation, an Open Graph image, the starter character and saving a field throw. A refined note whose body was updated alone, or a generated record filling a placed stub, is no longer refused for losing its project, and a filled stub keeps the order of its fields. `entityTitle` takes the form of the entry it is handed.
