---
id: A18
theme: Publishing and external presence
title: Website from the same content
canDo: Publish an internal handbook or a public site straight from the knowledge base, so the two never drift apart
feature: "`site` bundle — static builder, fingerprinted site CSS and scripts, reusable themes"
packages:
  - "@brains/site-builder-plugin"
  - "@brains/site-content"
  - "@brains/site-info"
  - "@rizom/site"
bundles: [site]
docs:
  [docs/customization-guide, docs/theming-guide, docs/external-site-authoring]
maturity: Production
checkedAt: 0.2.0-alpha.1155 # Sites can declare exact replacements for retired guest links. A site can link records to sections of an existing page without generating detail pages. Cover review: a page takes its cover and Open Graph images from an entry's fields, never from a block its body opens with; this capability's surface is unchanged.
---
