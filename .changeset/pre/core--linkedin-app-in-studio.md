---
"@brains/deploy-support": patch
"@brains/linkedin-import": patch
"@brains/linkedin-oauth": patch
"@brains/linkedin-publishing": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

The LinkedIn app a brain publishes with is entered in Studio, under **Brain → Connections → LinkedIn posting**: its client ID, its secret and, to post on a page, the page's number. They are kept encrypted on the brain and apply without a restart. `linkedin-publishing` no longer takes `oauth` or `organizationId` in `brain.yaml`, and `LINKEDIN_PUBLISHING_CLIENT_ID`, `LINKEDIN_PUBLISHING_CLIENT_SECRET` and a fleet user's `linkedinPublishingClientSecret` are gone: a brain that set them removes them and enters the app in Studio.
