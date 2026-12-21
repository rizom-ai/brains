---
"@rizom/brain": patch
"@brains/deploy-support": patch
"@brains/email": patch
"@brains/utils": patch
---

A brain without mail now deploys. The generated `.env.schema` no longer marks `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` as required, so the Deploy workflow's env validation passes with none of them set, as `brain init` and the getting-started guide already said. Setting `MAIL_API_KEY` turns mail on, and the schema then requires `MAIL_TO` and `MAIL_FROM` too, so a deploy with the key but without the sender or the owner's address stops at validation. `brain secrets:push --dry-run` lists those two as required only when `MAIL_API_KEY` is set.

`brain init` now writes `HCLOUD_TOKEN` to `.env.example` with the other Hetzner variables. Provisioning and every deploy need it, and it was missing.

A new personal, professional or team brain now needs `BRAIN_ENCRYPTION_KEY` before its first deploy, as the deployment guide says: the Studio settings its `brain.yaml` enables cannot be saved without it. Its generated `.env.schema` marks the key required, so `brain secrets:push --dry-run` lists it under "Required before first deploy" instead of "Safe to ignore for now", and the deploy and provision workflows stop at env validation without it. A headless brain is unchanged, and an existing brain keeps its `.env.schema`.
