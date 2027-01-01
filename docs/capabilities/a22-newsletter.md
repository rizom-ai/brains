---
id: A22
theme: Publishing and external presence
title: Newsletter and subscribers
canDo: Draft, schedule and send a newsletter
feature: "`@brains/newsletter` (Buttondown or Resend, optionally managed in Studio)"
packages:
  - "@brains/newsletter"
bundles: [publishing]
docs: [docs/publishing-integrations]
maturity: Shipped
note: needs a Buttondown or Resend account
checkedAt: 0.2.0-alpha.1337 # Newsletter addresses review: links and pictures in an issue now have addresses that work in a mail; drafting, scheduling and subscribers are unchanged. Automatic newsletter review: with autoSendOnPublish a post is mailed once, through the publishing queue, when it is first published; drafting, scheduling and subscribers are unchanged. Unknown send review: an issue that may already have gone out is sent again only after a confirmation that says so, and Buttondown is asked first whether it has it; drafting, scheduling and subscribers are unchanged. One place per page review: the hint to set up outgoing email names Settings → Connections; sending and subscribers are unchanged. Waitlist review: with Resend, a reader whom another capability signs up is not mailed a link when they are on the list already; drafting, scheduling and sending are unchanged. Overlapping writes review: a sign-up link works once and for a day, as before; drafting, scheduling and sending are unchanged. Confirmed sign-up review: with Resend the brain mails a link and nothing changes on the list until it is confirmed, so the sign-up form also needs the brain's outgoing email; drafting, scheduling and sending are unchanged. Buttondown API review: unsubscribing keeps the reader on record, paying subscribers are listed, and an address that never confirmed is mailed again.
---
