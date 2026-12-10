---
"@rizom/brain": patch
---

Email triage no longer gets stuck on one email. A message the model cannot classify, or a model call that hangs, is tried up to three times with a time limit and then filed as "Unclassified email" for you to review, so the mail after it keeps arriving. Only a failure to save the email holds the mailbox, and when that lasts more than 30 minutes the brain's health turns red and says how long. A brain with a mailbox configured but no email triage installed now reports this clearly at startup instead of silently reading nothing.
