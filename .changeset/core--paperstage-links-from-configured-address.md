---
"@rizom/brain": patch
"@brains/paperstage-intake": patch
"@brains/http-host": patch
"@brains/utils": patch
---

The link in a Paperstage sign-in or drawing mail always leads to the brain's own configured address: its domain, the `www` one beside it, or its preview. A request that names another host is refused, so nobody can have the brain mail a person a link to a site of theirs with that person's sign-in token in it.

`X-Forwarded-Host` is read only from the connection the brain's proxy uses, as the visitor's address already was; from any other it is dropped. A proxy that reaches the brain from a public address must pass `Host` on unchanged.
