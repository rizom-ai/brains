---
id: A47
theme: Publishing and external presence
title: Forms, contact and quizzes on the site
canDo: Put a contact form, custom multi-step forms or a scored quiz with an emailed report on the site, edited in Studio as the test a visitor takes and tried there before it goes live; submissions are private and show up in the Inbox
feature: "`form` (site bundle), `contact` and `quiz` add-ons. A contact message can be free text or a single choice."
packages:
  - "@brains/form"
  - "@brains/contact"
  - "@brains/quiz"
bundles: [site, add-on]
docs: [docs/publishing-integrations]
maturity: Shipped
checkedAt: 0.2.0-alpha.1325 # Overlapping writes review: forms stay open when a restart stops the daily check, and a report that was sent is never marked otherwise. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
