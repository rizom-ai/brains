---
"@rizom/ops": patch
---

Keep pilot TLS overrides scoped to one user. Stage `certificatePem` and `privateKeyPem` together in the user's local secrets file instead of using fleet environment variables or `_FILE` inputs. Unrelated edits preserve an existing pair. `cert:bootstrap --handle` cannot publish to fleet secrets.
