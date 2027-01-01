---
"@brains/utils": patch
---

Long chat messages no longer split a Unicode code point between messages. Repeated requests triggered inside a callback now share the ongoing work or wait for the trailing debounce, and best-effort calls handle immediate failures like rejected promises.
