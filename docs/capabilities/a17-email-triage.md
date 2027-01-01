---
id: A17
theme: Onboarding and process continuity
title: Inbound email triage
canDo: Have incoming email sorted into categories (opportunity, recruiting, work, admin, personal) and surfaced as items to deal with (the mailbox itself is left untouched)
feature: "`interfaces/email` (IMAP intake) + `@brains/email-workflows` derived triage"
packages:
  - "@brains/email"
  - "@brains/email-workflows"
bundles: [chat, add-on]
docs: [docs/interface-setup]
maturity: Shipped
note: opt-in
# SMTP retries changed only for outbound messages. Mailbox intake and triage are unchanged.
checkedAt: 0.2.0-alpha.1327 # Unknown send review: an outgoing mail whose relay refuses the connection counts as not sent; sorting incoming mail is unchanged. Overlapping writes review: a reply revision saved while the one before it is sent stays a draft; sorting mail is unchanged. The index of thread positions declares its states; sorting incoming mail is unchanged. Mail listener review: connecting, reading and waiting for mail are now declared steps; incoming mail is unchanged. Connection setup review: the brain can answer an Admin with a link to a shared connection's form, and LinkedIn's app form leads straight to LinkedIn's approval; only the outgoing sender address can be filled in by a link; incoming mail is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote. Kept words review: words written into a reply's entry while the reply is sent stay as its next revision, still a draft.
---
