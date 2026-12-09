---
"@brains/core": patch
"@rizom/brain": patch
---

The Paperstage try page (`/paperstage/new`) is an editor: the outline on the left, the stage playing it on the right as it is written, a stage picker that writes `stage:` into the outline, and one button that makes it a paperstage. It posts through the forms engine as before. A built-in form may now render its own section (`render`); the engine still issues the token and handles the post. Paperstage now uses the `paperstage` library 0.3.3, whose stage sizes its words by itself, so it plays in a panel.
