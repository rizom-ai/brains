---
"@rizom/ops": patch
---

`cert:bootstrap --handle` now requests only the pilot user's deployed names and verifies the returned certificate against the new key and a pinned RSA Origin CA. Supply the shared `CF_ZONE_ID`, `ORIGIN_CA_FILE` and `ORIGIN_CA_SHA256`. A per-user request no longer changes zone settings or overwrites a previous attempt. Shared and standalone bootstrap still request wildcards.
