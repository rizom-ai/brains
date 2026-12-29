---
"@rizom/brain": patch
"@rizom/brain-ui": patch
"@rizom/ops": patch
---

Brains now need Bun 1.5.0 or later. Every `brain` command stops on an older Bun and names the version it found, and the packages declare `bun >=1.5.0` in `engines`. Packages from `brain package create` typecheck with `bun check`, Bun's built-in type checker: their `check` script is `bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json`. Their `build` still runs `tsc`, which writes the declarations. To move an existing package over, copy the new `check` script.
