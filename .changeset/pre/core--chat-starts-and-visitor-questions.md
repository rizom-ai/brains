---
"@brains/web-chat": patch
"@brains/chat": patch
"@brains/email": patch
"@rizom/brain": patch
---

A visitor's question that stops before the AI is asked no longer costs anything, and the visitor can ask again at once. Before, it was charged at the most an answer can cost, and that visitor was turned away until the answer's time limit had passed. A question whose AI call may have started is still charged as before.

A Discord bot added in Connections that cannot start while the brain starts is tried again until it can. Before, it stayed off until the next restart. A bot whose settings are wrong is still reported once and not tried again.

On a phone, opening the Ask box again while it is closing now covers the page and lets Back close it, as opening it the first time does.

When the brains that could help with a question could not be looked up, the next request looks again instead of leaving that question without the offer.
