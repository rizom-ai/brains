---
"@rizom/brain": patch
"@brains/ai-service": patch
---

A search hit whose recorded address is not a web page no longer fails the answer. Before, a hit with a `url`, `permalink` or `canonicalUrl` such as `example.com/a` or `/posts/a` stopped the whole turn after the model had answered. Now an address that is not an absolute `http` or `https` URL is not used as the source's link: the source is listed linked to the site's page for it, or without a link when the site does not show that type.
