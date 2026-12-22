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
checkedAt: 0.2.0-alpha.1143 # Cover review: a page takes its cover and Open Graph images from an entry's fields, never from a block its body opens with; this capability's surface is unchanged. Preview build review: the preview build is offered only to who can open the preview; this capability's surface is unchanged.
---
