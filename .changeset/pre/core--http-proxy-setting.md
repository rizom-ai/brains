---
"@rizom/brain": patch
---

`http.proxy` in `brain.yaml` names what is in front of the brain, and the brain reads a visitor's address for per-visitor limits from that proxy's header only: `cloudflare` (the default, the generated deployment) reads `CF-Connecting-IP`, `reverse-proxy` reads the last `X-Forwarded-For` entry, and `none` reads no header. Before, a request from a private-network peer was taken at its word in either header, so behind a proxy that is not Cloudflare a visitor could send their own `CF-Connecting-IP` to get a fresh allowance or spend another address's, and a brain reachable directly from a private network trusted any header. The generated Cloudflare deployment needs no change. A brain behind another reverse proxy, which until now was read from `X-Forwarded-For`, sets `http.proxy: reverse-proxy`; without it, every visitor shares the proxy's allowance.
