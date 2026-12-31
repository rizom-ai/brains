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
checkedAt: 0.2.0-alpha.1309 # One place per page review: Site is a page of Publishing, with the site's words and settings behind •••; building and publishing are unchanged. A canceled build no longer hides the failure before it, so the next build renders again; publishing from the same content is unchanged. The MCP access changes leave publishing from the same content and asset fingerprinting unchanged. Changed: before a public entry leaves the site because it uses what another brain shared, the approval says so, and a site build names the section texts it leaves out; the claim holds as written.
---
