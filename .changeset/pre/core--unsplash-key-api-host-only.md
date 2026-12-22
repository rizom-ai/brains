---
"@rizom/brain": patch
"@brains/stock-photo": patch
---

`stock-photo_select` now takes a download location only on `https://api.unsplash.com/`, and the select-photo job checks it again. The Unsplash client sends its API key to no other host, refuses a download location anywhere else, and follows no redirect from a request that carries the key, search included. Before, the download location from the tool's input was fetched with the key in its `Authorization` header, wherever it pointed and wherever it redirected.
