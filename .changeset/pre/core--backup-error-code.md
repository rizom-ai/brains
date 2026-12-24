---
"@rizom/brain": patch
---

When `brain backup upload`, `list` or `download` cannot reach or use the bucket, the message now names the kind of failure, such as `AccessDenied` or `TLSHandshakeFailed`. The provider's own error text is still left out, because it can contain signed addresses.
