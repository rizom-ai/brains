---
"@rizom/brain": patch
---

Studio's **Content sync** page now shows a Git repository the brain has not reached yet as the state **Not connected yet**, with the reason, instead of only through a failed sync's issue, which opening the page could clear. A sync that first reaches the repository and refuses to connect it, because the repository and the brain both hold content, is now reported as a refused start is: a standing **Repository connection** issue and a degraded `directory-sync:git-connection` health check, instead of a plain Git issue. Both clear once a sync or a start connects.
