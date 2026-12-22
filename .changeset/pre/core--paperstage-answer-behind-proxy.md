---
"@brains/paperstage-intake": patch
---

A presenter can ask a question on stage on a deployed brain again. Behind the brain's TLS-terminating proxy every question was refused as coming from elsewhere, because the brain compared the browser's https address with the plain-http request the proxy forwards.
