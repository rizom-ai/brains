---
id: A16
theme: Onboarding and process continuity
title: A single "needs your attention" list
canDo: Get one screen for everything that needs a human decision, instead of hunting across the system
feature: "`@brains/unified-inbox` (in every brain) with recurring checks: flagged mail, conflicts, contact requests, quiz results, blocked tasks, FAQs, discovered peer brains and system-health warnings, plus a daily email digest"
packages:
  - "@brains/unified-inbox"
  - "@brains/recurring-checks"
bundles: [core]
docs: [docs/studio]
maturity: Shipped
checkedAt: 0.2.0-alpha.1283 # Background work review: stopping the brain also ends a recurring check still waiting to be queued; what the Inbox shows is unchanged. Dismissed alerts: dismissing an alert the brain is still sending now keeps it dismissed. Next steps review: the Inbox holds the same items; its line on Home now says how many come from each source. Kept entries (2026-12-25): the Inbox says when applying a lost edit takes a public entry off the site, and a drive save that would is refused in words. The rest is unchanged.
---
