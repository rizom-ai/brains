---
"@rizom/brain": patch
---

A brain without a content repo no longer needs `GIT_SYNC_TOKEN`. The generated `.env.schema` keeps it sensitive but drops `@required`, so a deploy's env validation passes without it, and `brain init` lists it in `.env.example` only when `--content-repo` is given. A remote that asks for a credential and gets none fails at its first pull or push with an error naming `GIT_SYNC_TOKEN`.
