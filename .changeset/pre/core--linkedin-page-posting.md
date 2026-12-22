---
"@brains/contracts": patch
"@brains/deploy-support": patch
"@brains/linkedin-oauth": patch
"@brains/linkedin-publishing": patch
"@brains/social-media": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

A brain can post to an organization's LinkedIn page through Studio's **Connect LinkedIn**. Set `plugins.linkedin-publishing.organizationId` and use a LinkedIn app with the Community Management API; the person connecting must be an admin of the page. Fleet users keep the app's client secret as `linkedinPublishingClientSecret` in their encrypted secrets.

LinkedIn posts with a document or a video keep parentheses, asterisks and other characters LinkedIn reads as markup; hashtags still link.
