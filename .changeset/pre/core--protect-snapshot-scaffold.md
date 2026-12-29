---
"@rizom/ops": patch
---

Refuse in-place `init` and `upgrade` when the pilot Deploy workflow references `snapshot_id`. Compare a separate starter instead of replacing operator-owned backup gates and companion scripts.
