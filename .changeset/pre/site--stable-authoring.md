---
"@rizom/site": patch
"@rizom/site-rizom-ai": patch
---

Make `languagePath`, `SOCIAL_LINK_PLATFORM_LABELS` and `SiteDefinitionOverrides` stable. Remove the experimental validators, `NavigationSlots` and `SiteContent*Definition` types from site authoring exports. Migrate site packages to `defineSite`, `defineSection` and `sectionGroup`; existing instance `src/site-content.ts` files continue to load.
