---
"@brains/utils": patch
"@brains/contracts": patch
"@brains/site-composition": patch
"@brains/site-engine": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@brains/site-builder-plugin": patch
"@brains/atproto": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A note can link to another brain's entry, and the site links to that entry's page.

- Write the link as `[[@yeehaa.io/post/scale-without-a-center|words]]`: the brain's domain after `@`, then the entry's type and id, as a link to your own brain's entry is written.
- When an entry with such a link is saved, your brain asks that brain where the entry is, and asks again every day. The site links the words to the entry's page there once that brain answers. An entry that brain does not show publicly stays as its words, never a dead link.
- Any brain may ask yours where one of your public, published entries is. It gets the title and the page, never the text, and no AI model runs to answer.
- Studio shows such a link as its words for now.
- A type name is lowercase letters, digits and dashes, starting with a letter, so it is never mistaken for a brain's domain. A plugin registering any other name is refused.
