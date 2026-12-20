---
"@rizom/brain": patch
"@rizom/ops": patch
---

Run on Bun 1.5. The generated standalone and fleet Docker images, the repository toolchain and the rover-pilot build workflow move to Bun 1.5.0, and runtime dependency locks must now be generated with it. A bundled Brain keeps Zod's English validation messages: Bun 1.5's bundler drops the side effect that installs them, which turned every refused value into a bare "Invalid input", so the Brain now installs them itself.

Studio's link search stays by the cursor: it no longer stays where the line sat before it redrew as the search took focus.
