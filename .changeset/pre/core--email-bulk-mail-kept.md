---
"@rizom/brain": patch
---

Email triage no longer throws away newsletters and other list mail. Any message with a `List-Unsubscribe` or `List-Id` header, or marked as bulk, is now sorted like any other email and kept, filed as low priority with no reply needed and marked as bulk. It stays out of your Inbox and out of the default email triage list, so it doesn't crowd your attention, but you can still find it in Mail Items in Studio or by asking the triage list for bulk mail. A call for proposals or an open round that arrives by newsletter keeps its "opportunity" category. Spam is still dropped.
