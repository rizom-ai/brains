---
"@rizom/brain": patch
---

Social posts publish to more than LinkedIn: each platform is a module behind one contract (its config, limits, template, post URL and publisher), and Bluesky is the second. Configure platforms under `social-media.platforms`, a section each; the old `social-media.linkedin` section is no longer read, so move it to `social-media.platforms.linkedin`. A Bluesky post is up to 300 characters, sent as the configured account with an app password (`identifier`, `appPassword: ${ATPROTO_APP_PASSWORD}`), with clickable links and a card for the first one. A post for a platform without a section fails its publish and says where to add it.
