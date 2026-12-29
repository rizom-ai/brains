---
"@brains/auth-service": patch
"@rizom/brain": patch
---

Signing in, inviting and revoking hold when two things happen at once or one of them fails.

- An invitation you resend or cancel while the brain marks it as expired keeps the new link, or stays cancelled.
- Cancelling an invitation no longer suspends someone who already came in through another setup link.
- Resending an invitation closes the delivery it replaces in the history.
- When you invited someone through an external peer and their link ran out, inviting the same peer again gives them a new link.
- Revoking a passkey ends its sessions and connections in the same step. If that fails nothing is revoked, and you can try again.
- Suspending someone, or giving them another role, ends their sessions in the same step. If that fails nothing changes, and you can try again.
- A passkey is stored only when the setup it belongs to completes, so a setup that fails can be tried again on the same device.
- An app that ends its connection with an older refresh token now ends the connection, also when the token was renewed since.
- After a failed sign-in service call, interrupted invitations are sent again without a restart.
