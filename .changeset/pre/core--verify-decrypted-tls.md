---
"@rizom/ops": patch
---

Validate a pilot's decrypted TLS override before exporting any deployment secrets. Only a record with neither field can use shared defaults. Reject empty, malformed, mismatched or mixed-key pairs before Kamal can receive them.
