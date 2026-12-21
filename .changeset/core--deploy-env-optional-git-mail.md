---
"@rizom/brain": patch
"@brains/deploy-support": patch
"@brains/email": patch
"@brains/utils": patch
---

A brain without mail now deploys. The generated `.env.schema` no longer marks `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` as required, so the Deploy workflow's env validation passes with none of them set, as `brain init` and the getting-started guide already said. Setting `MAIL_API_KEY` turns mail on, and the schema then requires `MAIL_TO` and `MAIL_FROM` too, so a deploy with the key but without the sender or the owner's address stops at validation. `brain secrets:push --dry-run` lists those two as required only when `MAIL_API_KEY` is set.

`brain init` now writes `HCLOUD_TOKEN` to `.env.example` with the other Hetzner variables. Provisioning and every deploy need it, and it was missing.
