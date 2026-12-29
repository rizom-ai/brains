---
"@rizom/brain": patch
---

A site's `entityDisplay` navigation `label` now reaches the site build. The brain's own config parsing kept only `show`, `slot` and `priority` and dropped `label`, so the generated list kept its plural name in the menu and in the installed app's shortcuts (Paperstage's "Paperstages" instead of "Gallery"). It now parses navigation with the site's own schema.
