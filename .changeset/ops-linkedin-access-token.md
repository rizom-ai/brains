---
"@rizom/brain": patch
"@rizom/ops": patch
---

A deployed brain can receive a LinkedIn access token. Fleet users keep it as `linkedinAccessToken` in their encrypted secrets, which deploy injects as `LINKEDIN_ACCESS_TOKEN`; the shared Kamal config now passes that variable to the container for fleet and standalone brains alike, so the social-media plugin can publish.
