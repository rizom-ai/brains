---
"@rizom/brain": patch
---

Paperstage's sign-in and drawing mails carry a six-digit code beside the link, for an installed app or a browser the link does not open in. After asking, My paperstages and the editor's email box offer "Or enter the code from the email". The code signs in or lets the browser draw, as the link does. It works once and lives as long as the link, and using the link or the code uses up both. Five wrong codes void the link, and one network may try twenty codes an hour. Only a hash of the code is kept, and an unknown code gets the same answer as a wrong one. The code is bound to the browser that asked by a short-lived HttpOnly cookie.
