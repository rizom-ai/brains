---
id: A15
theme: Onboarding and process continuity
title: Guided onboarding
canDo: Save an idea, turn it into something useful in chat and optionally remember a preference
feature: "`@brains/onboarding` — an admin playbook started from chat"
packages:
  - "@brains/onboarding"
  - "@brains/playbooks"
bundles: [automation]
docs: [docs/feature-overview]
maturity: Pilot
note: "Off by default. When enabled, ask to start onboarding. A saved guide you edited is never replaced."
checkedAt: 0.2.0-alpha.1329 # Declared states review: a run that ended stays ended; onboarding is unchanged. Tasks and menu review: first-run setup is unchanged. Review changes do not alter onboarding or replace saved guides. Guide routing review: onboarding is for admins, so it moves on only in a chat that only admins read; its steps and optional preference are unchanged. Changed: before a public entry leaves the site because it uses what another brain shared, the approval says so, and a site build names the section texts it leaves out; the claim holds as written. Changed: a saved onboarding nobody edited becomes the newer version at the next start; an edited one is still not replaced, which the note now says. Changed: only what the brain is told after a finished task review; onboarding is unchanged. Changed: only the task review guide's example; onboarding and saved guides are unchanged. Changed: only the note after a finished task review; onboarding is unchanged. Changed: only what a repeated review compares; onboarding is unchanged. Changed: someone without an idea gets one to say yes to, the result is written in chat before anything more is saved, and the guide ends with a question that brings the idea back; onboarding is still off by default and an edited guide is kept.
---
