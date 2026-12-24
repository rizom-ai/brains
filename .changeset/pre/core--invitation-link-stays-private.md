---
"@brains/auth-service": patch
"@rizom/brain": patch
---

When someone accepts an invitation through their own brain, the page for a failed sign-in no longer shows the invitation link to a browser that did not start it. Before, whoever runs the other brain could have used that link to register a passkey on the invited account. A brain now also names itself when it answers a sign-in, and an answer from another brain than the one asked is refused.
