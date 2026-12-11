---
"@brains/contracts": patch
"@brains/linkedin-oauth": patch
"@brains/linkedin-import": patch
"@brains/linkedin-publishing": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/social-media": patch
"@rizom/brain": patch
---

The Anchor can now connect LinkedIn for publishing from Studio, instead of pasting a 60-day token into the brain's secrets. Add `linkedin-publishing` with the brain's own LinkedIn app (Share on LinkedIn and Sign In with OpenID Connect, separate from the profile import's app) and **Connect LinkedIn** under Publish → LinkedIn. The brain reads the token at each publish, so a new connection applies to the next post without a restart. With a `linkedin` section and no `accessToken`, `social-media` publishes with that connection; a post fails with "LinkedIn is not connected" or "LinkedIn connection expired" until the Anchor connects.
