---
"@brains/auth-service": patch
"@rizom/brain": patch
---

Fix passkey setup for invitations delivered through Matrix and other registered channels. Registration checks that the channel is still registered and the delivery address matches the invited identity. Resend older invitations to mixed-case non-email addresses so their delivery receipts preserve the original case.
