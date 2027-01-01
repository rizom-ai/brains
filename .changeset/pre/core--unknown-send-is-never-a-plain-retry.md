---
"@rizom/brain": patch
"@rizom/brain-ui": patch
"@brains/content-pipeline": patch
"@brains/contracts": patch
"@brains/email": patch
"@brains/newsletter": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/social-media": patch
"@brains/studio": patch
"@brains/utils": patch
---

A newsletter or social post that may already have gone out is no longer shown as failed with a plain **Retry**. When the provider never answers, or the brain stops before it does, the entry says **May have gone out**. Queueing, retrying and publishing it are refused, also after a restart or an edit of its status. **Send again…** in Studio, or `send-again` in Chat and the CLI, sends it after a confirmation that says it may go out twice. Before that the brain asks Buttondown or Bluesky whether it went out, and sends nothing if it did. Resend and LinkedIn cannot be asked, so check there first.

Buttondown's answers are read as its API documents them. A newsletter it accepted with a status such as `in_flight`, or without a publish date, was marked failed before, and a retry mailed every subscriber again.

Mail to an SMTP relay that refuses the connection was treated as possibly delivered and held back for 24 hours. It counts as not sent now, and the next try sends it.

Package authors: a provider throws `PublishNotSentError` when a publish certainly did not go out; any other error means nobody knows. Add `unconfirmed` to the `status` values of a type that publishes elsewhere, and `findPublished` to a provider that can look up what it sent.
