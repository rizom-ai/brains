---
id: A23
theme: Publishing and external presence
title: Social drafts
canDo: Generate LinkedIn and Bluesky posts from existing material, and publish them to LinkedIn with an image, a PDF carousel or a short video, or to Bluesky with a link card, an image or a short video
feature: "`@brains/social-media`"
packages:
  - "@brains/social-media"
  - "@brains/video"
bundles: [publishing]
docs: [docs/publishing-integrations]
maturity: Shipped
note: LinkedIn and Bluesky; publishing needs the platform's section under social-media.platforms. LinkedIn posts go out as the Anchor, or on an organization's page with a LinkedIn app approved for the Community Management API
checkedAt: 0.2.0-alpha.1327 # Unknown send review: a post that may already have gone out is sent again only after a confirmation that says so, and Bluesky is asked first whether it has it; drafts are unchanged. One place per page review: LinkedIn is connected under Settings → Connections; drafts are unchanged. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; drafts and publishing are unchanged. Document title review: a PDF posted to LinkedIn now shows its title instead of its file name; what this capability offers is unchanged. Derived entries review: a draft made private stays as it is and is not written again; drafts and publishing are otherwise unchanged.
---
