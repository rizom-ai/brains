---
"@rizom/site-rizom-ai": patch
---

The package declares `zod`, which its type declarations import. Before, a consumer's type checker found `zod` only because `@rizom/site` happened to install it.
