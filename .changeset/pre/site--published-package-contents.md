---
"@rizom/site-books": patch
"@rizom/site-docs": patch
"@rizom/site-paperstage": patch
"@rizom/site-rizom-ai": patch
"@rizom/site-rizom-work": patch
"@rizom/site-seminar": patch
"@rizom/site-thefourth": patch
"@rizom/theme-books": patch
"@rizom/theme-thefourth": patch
---

Each of these packages from npm carries its license text in a `LICENSE` file: AGPL-3.0 for the site packages, Apache-2.0 for the themes. `@rizom/site-rizom-ai` is also a third of its former download size: it ships the built `dist` its exports resolve to, without the source map and without the `src` files that import packages npm does not have.
