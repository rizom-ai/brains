---
"@rizom/brain": patch
---

The brain character and skills are now always public. They are the brain's public identity: the public dashboard and the agent card are built from them. Studio no longer offers a visibility choice for them, and a write that would store one as shared or restricted is refused. Entity types can pin their visibility with the new `fixedVisibility` setting; Studio's grouping definitions use it to stay shared.
