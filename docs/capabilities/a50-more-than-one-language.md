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
checkedAt: 0.2.0-alpha.1143 # Cover review: a page takes its cover and Open Graph images from an entry's fields, never from a block its body opens with; this capability's surface is unchanged. Preview build review: the preview build is offered only to who can open the preview; this capability's surface is unchanged.
---
