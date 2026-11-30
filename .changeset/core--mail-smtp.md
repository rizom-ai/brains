---
"@rizom/brain": patch
---

A brain's email goes out under its own name: a brain named The Fourth sends as `The Fourth <brain@example.com>`, whatever name the `from` setting carries. The `email` interface can also send through any SMTP relay: set `transport: smtp` with the relay's `host`, `port`, `user` and `password`. A temporary refusal is tried again, and a permanent one fails at once.
