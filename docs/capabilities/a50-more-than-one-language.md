---
id: A50
theme: Publishing and external presence
title: A site in more than one language
canDo: Build every page once per language from its own copy
feature: Bilingual site builds with fingerprinted shared CSS and scripts
packages:
  - "@brains/site-builder-plugin"
  - "@rizom/site"
bundles: [site]
docs: []
maturity: Pilot
note: pages fed by entities (lists and details) are built in the default language only, menu label included
checkedAt: 0.2.0-alpha.1316 # One place per page review: Studio's menu puts every page in one place under seven sections; this capability works as before. A canceled build no longer hides the failure before it; building each language is unchanged. Rechecked localized routes, layout copy and sitemaps with the revised MCP boundary. Entity pages remain in the default language. Changed: before a public entry leaves the site because it uses what another brain shared, the approval says so, and a site build names the section texts it leaves out; the claim holds as written.
---
