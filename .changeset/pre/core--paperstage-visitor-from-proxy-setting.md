---
"@brains/paperstage-intake": patch
---

Paperstage's visitor limits now follow the brain's `http.proxy` setting. Paperstage worked out each visitor's address itself as if Cloudflare were always in front, so behind another reverse proxy every visitor shared one hourly allowance, and a visitor could claim a fresh address with each request. It now counts the address the brain resolved for the request.
