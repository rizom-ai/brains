---
"@rizom/ops": patch
---

The `@rizom/ops` package from npm carries its license text (the AGPL-3.0 `LICENSE` file), and its type declarations resolve in a TypeScript project: the types of `@rizom/ops` and `@rizom/ops/deploy` are bundled into `dist/index.d.ts` and `dist/deploy.d.ts` and no longer import `@brains/*` packages, which do not exist on npm. The schema types come from `zod`, which is now a dependency. `@rizom/ops/deploy` types now cover everything the entry exports, including `verifyRuntimeImage` and the image helpers.
